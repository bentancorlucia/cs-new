-- ============================================================
-- Instagram (Comunicaciones): cuentas conectadas, cola de
-- publicaciones con aprobación, espejo de posts y métricas diarias.
--
-- Mismo modelo que los mails:
--   * una publicación = una fila, creada antes de publicar: es la cola y
--     el historial; nace en borrador y sale cuando alguien la aprueba
--     (ahora o programada);
--   * el worker (service_role) toma con FOR UPDATE SKIP LOCKED, reintenta
--     con espera creciente y respeta un tope de seguridad por cuenta en
--     24 h (config.ig_limite_24h, más bajo que el límite de Meta);
--   * el token de Meta vive en ig_credenciales, que solo lee service_role:
--     nunca llega al navegador.
-- ============================================================

-- ------------------------------------------------------------
-- Permisos
-- ------------------------------------------------------------
-- Publicar (crear, aprobar, cancelar, reintentar): secretaría, super_admin
-- y tienda. Conectar o desconectar cuentas: solo puede_gestionar().
CREATE FUNCTION comunicaciones.puede_publicar_ig() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT contabilidad._tiene_rol(ARRAY['super_admin', 'secretaria', 'tienda']);
$$;

CREATE FUNCTION comunicaciones._exigir_publicacion_ig() RETURNS void
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT socios._exigir(ARRAY['secretaria', 'tienda']) $$;

-- Solo desde el servidor (service_role o sin JWT: migraciones, tests).
CREATE FUNCTION comunicaciones._exigir_servidor() RETURNS void
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_claims text := current_setting('request.jwt.claims', true);
BEGIN
  IF v_claims IS NOT NULL AND v_claims <> '' AND (v_claims::jsonb ->> 'role') <> 'service_role' THEN
    RAISE EXCEPTION 'Solo desde el servidor' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- URLs públicas (https) que Meta pueda descargar.
CREATE FUNCTION comunicaciones._urls_publicas(p_urls text[]) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p_urls IS NOT NULL
     AND NOT EXISTS (SELECT 1 FROM unnest(p_urls) u WHERE u IS NULL OR u !~ '^https://[^\s/]+\.[^\s/]+/\S+$')
$$;

-- ------------------------------------------------------------
-- Tope de seguridad
-- ------------------------------------------------------------
-- Meta deja publicar hasta 100 posts por API cada 24 h; este tope es
-- nuestro y más bajo, contra un error que publique en loop.
ALTER TABLE comunicaciones.config
  ADD COLUMN ig_limite_24h integer NOT NULL DEFAULT 25 CHECK (ig_limite_24h BETWEEN 1 AND 100);

-- La tienda edita config (WhatsApp), pero el tope solo lo cambia gestión.
CREATE FUNCTION comunicaciones._config_ig_limite() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NEW.ig_limite_24h IS DISTINCT FROM OLD.ig_limite_24h THEN
    PERFORM comunicaciones._exigir_gestion();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER config_ig_limite BEFORE UPDATE ON comunicaciones.config
  FOR EACH ROW EXECUTE FUNCTION comunicaciones._config_ig_limite();

-- ------------------------------------------------------------
-- Cuentas y credenciales
-- ------------------------------------------------------------
CREATE TABLE comunicaciones.ig_cuentas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ig_user_id text NOT NULL UNIQUE,
  username text NOT NULL CHECK (length(btrim(username)) > 0),
  nombre text,
  foto_url text,
  -- Desconectar no borra: deja la cuenta inactiva (el historial queda).
  activa boolean NOT NULL DEFAULT true,
  conectada_por uuid,
  conectada_at timestamptz NOT NULL DEFAULT now(),
  ultimo_sync_at timestamptz,
  ultimo_error text,
  permisos text[] NOT NULL DEFAULT '{}'
);

-- Una por cuenta. SIN políticas ni grants para authenticated: solo la lee
-- y escribe service_role. Sin auditoría (copiaría el token).
CREATE TABLE comunicaciones.ig_credenciales (
  cuenta_id uuid PRIMARY KEY REFERENCES comunicaciones.ig_cuentas (id) ON DELETE CASCADE,
  access_token text NOT NULL CHECK (length(access_token) > 0),
  -- NULL: el token que usamos no vence.
  expira_at timestamptz,
  permisos text[] NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now()
);

-- ------------------------------------------------------------
-- Publicaciones (la cola)
-- ------------------------------------------------------------
CREATE TABLE comunicaciones.ig_publicaciones (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cuenta_id uuid NOT NULL REFERENCES comunicaciones.ig_cuentas (id) ON DELETE RESTRICT,
  tipo text NOT NULL CHECK (tipo IN ('imagen', 'carrusel')),
  caption text NOT NULL DEFAULT '' CHECK (char_length(caption) <= 2200),
  -- URLs públicas (https), en orden. Imagen: una; carrusel: de 2 a 10.
  imagenes text[] NOT NULL,
  alt_text text,
  origen text NOT NULL DEFAULT 'manual' CHECK (origen IN ('manual', 'producto', 'evento')),
  ref_tipo text,
  ref_id text,
  plantilla text,
  -- borrador → aprobada → publicando → publicada | fallida;
  -- cancelada desde borrador, aprobada o fallida.
  estado text NOT NULL DEFAULT 'borrador'
    CHECK (estado IN ('borrador', 'aprobada', 'publicando', 'publicada', 'fallida', 'cancelada')),
  programada_para timestamptz,
  -- Contenedores creados en Meta (hijos del carrusel y el carrusel).
  container_ids text[] NOT NULL DEFAULT '{}',
  media_id text,
  permalink text,
  intentos smallint NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  proximo_intento timestamptz NOT NULL DEFAULT now(),
  -- Mientras está publicando; si se vence, la corrida murió.
  bloqueado_hasta timestamptz,
  error text,
  creado_por uuid DEFAULT contabilidad._usuario(),
  aprobado_por uuid,
  aprobado_at timestamptz,
  publicada_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (cardinality(imagenes) BETWEEN 1 AND 10),
  CHECK ((tipo = 'imagen' AND cardinality(imagenes) = 1) OR (tipo = 'carrusel' AND cardinality(imagenes) >= 2)),
  CHECK (comunicaciones._urls_publicas(imagenes)),
  CHECK (num_nonnulls(ref_tipo, ref_id) <> 1),
  CHECK (origen = 'manual' OR ref_id IS NOT NULL),
  CHECK (CASE estado WHEN 'borrador' THEN aprobado_at IS NULL
                     WHEN 'cancelada' THEN true
                     ELSE aprobado_at IS NOT NULL AND programada_para IS NOT NULL END),
  CHECK ((estado = 'publicando') = (bloqueado_hasta IS NOT NULL)),
  CHECK ((estado = 'publicada') = (publicada_at IS NOT NULL)),
  CHECK (estado <> 'publicada' OR media_id IS NOT NULL),
  CHECK (estado <> 'fallida' OR error IS NOT NULL)
);
CREATE INDEX ig_publicaciones_cola_idx ON comunicaciones.ig_publicaciones (programada_para) WHERE estado = 'aprobada';
CREATE INDEX ig_publicaciones_24h_idx ON comunicaciones.ig_publicaciones (cuenta_id, publicada_at) WHERE estado = 'publicada';
CREATE INDEX ig_publicaciones_cuenta_idx ON comunicaciones.ig_publicaciones (cuenta_id, estado);
CREATE INDEX ig_publicaciones_ref_idx ON comunicaciones.ig_publicaciones (ref_tipo, ref_id) WHERE ref_id IS NOT NULL;

-- Solo avanza de estado; el contenido se fija al aprobar.
CREATE FUNCTION comunicaciones._ig_publicacion_valida() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.estado <> 'borrador' THEN
      RAISE EXCEPTION 'Solo se borra una publicación en borrador';
    END IF;
    RETURN OLD;
  END IF;
  IF NEW.estado <> OLD.estado AND (OLD.estado, NEW.estado) NOT IN (
       ('borrador', 'aprobada'), ('borrador', 'cancelada'),
       ('aprobada', 'publicando'), ('aprobada', 'cancelada'),
       ('publicando', 'publicada'), ('publicando', 'aprobada'), ('publicando', 'fallida'),
       ('fallida', 'aprobada'), ('fallida', 'cancelada')) THEN
    RAISE EXCEPTION 'La publicación no pasa de % a %', OLD.estado, NEW.estado;
  END IF;
  IF OLD.estado <> 'borrador'
     AND (NEW.cuenta_id, NEW.tipo, NEW.caption, NEW.imagenes, NEW.alt_text, NEW.origen, NEW.ref_tipo, NEW.ref_id,
          NEW.plantilla, NEW.creado_por)
     IS DISTINCT FROM (OLD.cuenta_id, OLD.tipo, OLD.caption, OLD.imagenes, OLD.alt_text, OLD.origen, OLD.ref_tipo,
                       OLD.ref_id, OLD.plantilla, OLD.creado_por) THEN
    RAISE EXCEPTION 'Una publicación aprobada no cambia de contenido';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER ig_publicaciones_valida BEFORE UPDATE OR DELETE ON comunicaciones.ig_publicaciones
  FOR EACH ROW EXECUTE FUNCTION comunicaciones._ig_publicacion_valida();

-- ------------------------------------------------------------
-- Espejo de posts y métricas (las escribe el sync, service_role)
-- ------------------------------------------------------------
CREATE TABLE comunicaciones.ig_media (
  media_id text PRIMARY KEY,
  cuenta_id uuid NOT NULL REFERENCES comunicaciones.ig_cuentas (id) ON DELETE CASCADE,
  media_type text,          -- IMAGE, VIDEO, CAROUSEL_ALBUM
  media_product_type text,  -- FEED, REELS, STORY, AD
  caption text,
  permalink text,
  media_url text,
  thumbnail_url text,
  publicado_at timestamptz,
  -- Si salió de nuestra cola.
  publicacion_id uuid UNIQUE REFERENCES comunicaciones.ig_publicaciones (id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ig_media_cuenta_idx ON comunicaciones.ig_media (cuenta_id, publicado_at DESC);

-- Foto diaria de cada post: lo acumulado hasta ese día (Meta da las
-- métricas de un post como totales de toda su vida). NULL = Meta no la
-- informó (no es 0). saves corresponde a "saved" de Meta.
CREATE TABLE comunicaciones.ig_metricas_media (
  media_id text NOT NULL REFERENCES comunicaciones.ig_media (media_id) ON DELETE CASCADE,
  fecha date NOT NULL,
  views bigint CHECK (views >= 0),
  reach bigint CHECK (reach >= 0),
  likes bigint CHECK (likes >= 0),
  comments bigint CHECK (comments >= 0),
  saves bigint CHECK (saves >= 0),
  shares bigint CHECK (shares >= 0),
  total_interactions bigint CHECK (total_interactions >= 0),
  profile_visits bigint CHECK (profile_visits >= 0),
  follows bigint CHECK (follows >= 0),
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (media_id, fecha)
);

CREATE TABLE comunicaciones.ig_metricas_cuenta (
  cuenta_id uuid NOT NULL REFERENCES comunicaciones.ig_cuentas (id) ON DELETE CASCADE,
  fecha date NOT NULL,
  seguidores bigint CHECK (seguidores >= 0),
  reach bigint CHECK (reach >= 0),
  views bigint CHECK (views >= 0),
  accounts_engaged bigint CHECK (accounts_engaged >= 0),
  total_interactions bigint CHECK (total_interactions >= 0),
  likes bigint CHECK (likes >= 0),
  comments bigint CHECK (comments >= 0),
  saves bigint CHECK (saves >= 0),
  shares bigint CHECK (shares >= 0),
  profile_links_taps bigint CHECK (profile_links_taps >= 0),
  extra jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (cuenta_id, fecha)
);
COMMENT ON TABLE comunicaciones.ig_metricas_cuenta IS
  'Una fila por cuenta y día. Las métricas son las de ese día (no acumuladas) y Meta puede tardar hasta 48 h en '
  'completarlas: el sync vuelve a escribir los últimos días. Los datos faltantes quedan NULL, nunca 0.';
COMMENT ON TABLE comunicaciones.ig_metricas_media IS
  'Foto diaria por post con sus totales acumulados a esa fecha. Los datos faltantes quedan NULL, nunca 0.';

-- ------------------------------------------------------------
-- Cuentas: conectar (servidor, tras el OAuth) y desconectar (gestión)
-- ------------------------------------------------------------
-- La ruta del OAuth llama con service_role después de verificar la
-- sesión; igual se controla acá que quien conecta sea de gestión.
CREATE FUNCTION comunicaciones.conectar_ig_cuenta(
  p_ig_user_id text, p_username text, p_access_token text, p_conectada_por uuid,
  p_nombre text DEFAULT NULL, p_foto_url text DEFAULT NULL, p_permisos text[] DEFAULT '{}',
  p_expira_at timestamptz DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
BEGIN
  PERFORM comunicaciones._exigir_servidor();
  IF p_conectada_por IS NULL OR NOT EXISTS (
       SELECT 1 FROM public.perfil_roles pr JOIN public.roles r ON r.id = pr.rol_id
       WHERE pr.perfil_id = p_conectada_por AND r.nombre IN ('super_admin', 'secretaria')) THEN
    RAISE EXCEPTION 'Solo secretaría conecta cuentas de Instagram' USING ERRCODE = '42501';
  END IF;
  IF nullif(btrim(p_ig_user_id), '') IS NULL OR nullif(btrim(p_access_token), '') IS NULL THEN
    RAISE EXCEPTION 'Faltan la cuenta o el token';
  END IF;

  INSERT INTO comunicaciones.ig_cuentas (ig_user_id, username, nombre, foto_url, activa, conectada_por, conectada_at,
                                         ultimo_error, permisos)
  VALUES (btrim(p_ig_user_id), btrim(p_username), p_nombre, p_foto_url, true, p_conectada_por, now(), NULL,
          coalesce(p_permisos, '{}'))
  ON CONFLICT (ig_user_id) DO UPDATE
    SET username = EXCLUDED.username, nombre = EXCLUDED.nombre, foto_url = EXCLUDED.foto_url, activa = true,
        conectada_por = EXCLUDED.conectada_por, conectada_at = now(), ultimo_error = NULL, permisos = EXCLUDED.permisos
  RETURNING id INTO v_id;

  INSERT INTO comunicaciones.ig_credenciales (cuenta_id, access_token, expira_at, permisos, updated_at)
  VALUES (v_id, p_access_token, p_expira_at, coalesce(p_permisos, '{}'), now())
  ON CONFLICT (cuenta_id) DO UPDATE
    SET access_token = EXCLUDED.access_token, expira_at = EXCLUDED.expira_at, permisos = EXCLUDED.permisos,
        updated_at = now();
  RETURN v_id;
END;
$$;

-- Deja la cuenta inactiva y borra el token. Lo aprobado queda en la cola
-- pero no sale hasta que se vuelva a conectar.
CREATE FUNCTION comunicaciones.desconectar_ig_cuenta(p_cuenta uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM comunicaciones._exigir_gestion();
  UPDATE comunicaciones.ig_cuentas SET activa = false WHERE id = p_cuenta;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La cuenta no existe';
  END IF;
  DELETE FROM comunicaciones.ig_credenciales WHERE cuenta_id = p_cuenta;
END;
$$;

-- ------------------------------------------------------------
-- Publicaciones: crear, aprobar, cancelar, reintentar
-- ------------------------------------------------------------
CREATE FUNCTION comunicaciones.crear_ig_publicacion(
  p_cuenta uuid, p_tipo text, p_caption text, p_imagenes text[],
  p_alt_text text DEFAULT NULL, p_origen text DEFAULT 'manual', p_ref_tipo text DEFAULT NULL,
  p_ref_id text DEFAULT NULL, p_plantilla text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
  v_origen text := coalesce(p_origen, 'manual');
BEGIN
  PERFORM comunicaciones._exigir_publicacion_ig();
  IF NOT EXISTS (SELECT 1 FROM comunicaciones.ig_cuentas WHERE id = p_cuenta AND activa) THEN
    RAISE EXCEPTION 'La cuenta de Instagram no existe o está desconectada';
  END IF;
  IF p_tipo IS NULL OR p_tipo NOT IN ('imagen', 'carrusel') THEN
    RAISE EXCEPTION 'Tipo inválido (imagen o carrusel)';
  END IF;
  IF (p_tipo = 'imagen' AND coalesce(cardinality(p_imagenes), 0) <> 1)
     OR (p_tipo = 'carrusel' AND coalesce(cardinality(p_imagenes), 0) NOT BETWEEN 2 AND 10) THEN
    RAISE EXCEPTION 'Una imagen lleva una foto; un carrusel, de 2 a 10';
  END IF;
  IF NOT comunicaciones._urls_publicas(p_imagenes) THEN
    RAISE EXCEPTION 'Las imágenes tienen que ser URLs públicas (https)';
  END IF;
  IF char_length(coalesce(p_caption, '')) > 2200 THEN
    RAISE EXCEPTION 'El texto supera los 2200 caracteres';
  END IF;
  IF v_origen NOT IN ('manual', 'producto', 'evento') THEN
    RAISE EXCEPTION 'Origen inválido';
  END IF;
  IF v_origen <> 'manual' AND nullif(btrim(p_ref_id), '') IS NULL THEN
    RAISE EXCEPTION 'Falta la referencia del % a publicar', v_origen;
  END IF;

  INSERT INTO comunicaciones.ig_publicaciones (cuenta_id, tipo, caption, imagenes, alt_text, origen, ref_tipo, ref_id,
                                               plantilla)
  VALUES (p_cuenta, p_tipo, coalesce(p_caption, ''), p_imagenes, nullif(btrim(p_alt_text), ''), v_origen,
          CASE WHEN nullif(btrim(p_ref_id), '') IS NOT NULL THEN coalesce(nullif(btrim(p_ref_tipo), ''), v_origen) END,
          nullif(btrim(p_ref_id), ''), nullif(btrim(p_plantilla), ''))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

CREATE FUNCTION comunicaciones.aprobar_ig_publicacion(p_publicacion uuid, p_programada_para timestamptz DEFAULT now())
RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM comunicaciones._exigir_publicacion_ig();
  IF NOT EXISTS (SELECT 1 FROM comunicaciones.ig_publicaciones p JOIN comunicaciones.ig_cuentas c ON c.id = p.cuenta_id
                 WHERE p.id = p_publicacion AND c.activa) THEN
    RAISE EXCEPTION 'La publicación no existe o su cuenta está desconectada';
  END IF;
  UPDATE comunicaciones.ig_publicaciones
     SET estado = 'aprobada', aprobado_por = contabilidad._usuario(), aprobado_at = now(),
         programada_para = coalesce(p_programada_para, now()), proximo_intento = now()
   WHERE id = p_publicacion AND estado = 'borrador';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La publicación no está en borrador';
  END IF;
END;
$$;

CREATE FUNCTION comunicaciones.cancelar_ig_publicacion(p_publicacion uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM comunicaciones._exigir_publicacion_ig();
  UPDATE comunicaciones.ig_publicaciones SET estado = 'cancelada'
   WHERE id = p_publicacion AND estado IN ('borrador', 'aprobada', 'fallida');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La publicación no existe o ya no se puede cancelar';
  END IF;
END;
$$;

-- Vuelve a la cola una fallida, desde cero (contenedores nuevos).
CREATE FUNCTION comunicaciones.reintentar_ig_publicacion(p_publicacion uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM comunicaciones._exigir_publicacion_ig();
  UPDATE comunicaciones.ig_publicaciones
     SET estado = 'aprobada', intentos = 0, proximo_intento = now(), error = NULL, container_ids = '{}'
   WHERE id = p_publicacion AND estado = 'fallida';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La publicación no existe o no está fallida';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Worker (solo service_role)
-- ------------------------------------------------------------
-- Toma las aprobadas que ya vencieron (programada_para y proximo_intento
-- ≤ now()) de cuentas activas con token, sin pasar el tope de 24 h por
-- cuenta (publicadas en 24 h + las que están publicando). Una que quedó
-- "publicando" con el bloqueo vencido pasa a fallida y NO se reintenta
-- sola: pudo haber salido en Instagram.
CREATE FUNCTION comunicaciones.tomar_ig_publicaciones(p_limite integer DEFAULT 5)
RETURNS SETOF comunicaciones.ig_publicaciones
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_tope integer;
BEGIN
  PERFORM comunicaciones._exigir_servidor();
  -- Dos workers a la vez no cuentan el cupo cada uno por su lado.
  PERFORM pg_advisory_xact_lock(hashtext('comunicaciones.tomar_ig_publicaciones'));
  SELECT ig_limite_24h INTO v_tope FROM comunicaciones.config;

  UPDATE comunicaciones.ig_publicaciones
     SET estado = 'fallida', bloqueado_hasta = NULL,
         error = 'Se cortó mientras se publicaba: revisá en Instagram si salió antes de reintentar'
   WHERE estado = 'publicando' AND bloqueado_hasta < now();

  RETURN QUERY
  WITH uso AS (
    SELECT u.cuenta_id, count(*) AS n FROM comunicaciones.ig_publicaciones u
    WHERE u.estado = 'publicando' OR (u.estado = 'publicada' AND u.publicada_at > now() - interval '24 hours')
    GROUP BY u.cuenta_id
  ), candidatas AS (
    SELECT p.id, p.cuenta_id, p.programada_para, p.created_at
    FROM comunicaciones.ig_publicaciones p
    JOIN comunicaciones.ig_cuentas c ON c.id = p.cuenta_id
    WHERE p.estado = 'aprobada' AND p.programada_para <= now() AND p.proximo_intento <= now()
      AND c.activa AND EXISTS (SELECT 1 FROM comunicaciones.ig_credenciales k WHERE k.cuenta_id = p.cuenta_id)
    FOR UPDATE OF p SKIP LOCKED
  ), elegidas AS (
    SELECT c.id FROM (
      SELECT c.*, row_number() OVER (PARTITION BY c.cuenta_id ORDER BY c.programada_para, c.created_at) AS orden
      FROM candidatas c) c
    LEFT JOIN uso ON uso.cuenta_id = c.cuenta_id
    WHERE c.orden <= v_tope - coalesce(uso.n, 0)
    ORDER BY c.programada_para, c.created_at
    LIMIT greatest(coalesce(p_limite, 5), 0)
  )
  UPDATE comunicaciones.ig_publicaciones p
     SET estado = 'publicando', intentos = p.intentos + 1, bloqueado_hasta = now() + interval '15 minutes'
   WHERE p.id IN (SELECT id FROM elegidas)
  RETURNING p.*;
END;
$$;

-- Resultado del intento: publicada (queda en el espejo ig_media), o error
-- (transitorio: vuelve a la cola con espera creciente hasta 5 intentos;
-- permanente o agotado: fallida). Los contenedores se guardan para
-- reusarlos en el reintento.
CREATE FUNCTION comunicaciones.resultado_ig_publicacion(
  p_publicacion uuid, p_ok boolean, p_media_id text DEFAULT NULL, p_permalink text DEFAULT NULL,
  p_container_ids text[] DEFAULT NULL, p_error text DEFAULT NULL, p_permanente boolean DEFAULT false
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_p comunicaciones.ig_publicaciones;
BEGIN
  PERFORM comunicaciones._exigir_servidor();
  SELECT * INTO v_p FROM comunicaciones.ig_publicaciones WHERE id = p_publicacion FOR UPDATE;
  IF v_p.estado IS DISTINCT FROM 'publicando' THEN
    RETURN;
  END IF;
  IF p_ok THEN
    IF nullif(btrim(p_media_id), '') IS NULL THEN
      RAISE EXCEPTION 'Falta el media_id de la publicación';
    END IF;
    UPDATE comunicaciones.ig_publicaciones
       SET estado = 'publicada', media_id = btrim(p_media_id), permalink = p_permalink, publicada_at = now(),
           container_ids = coalesce(p_container_ids, container_ids), bloqueado_hasta = NULL, error = NULL
     WHERE id = p_publicacion;
    INSERT INTO comunicaciones.ig_media (media_id, cuenta_id, media_type, media_product_type, caption, permalink,
                                         media_url, publicado_at, publicacion_id)
    VALUES (btrim(p_media_id), v_p.cuenta_id, CASE v_p.tipo WHEN 'carrusel' THEN 'CAROUSEL_ALBUM' ELSE 'IMAGE' END,
            'FEED', v_p.caption, p_permalink, v_p.imagenes[1], now(), p_publicacion)
    ON CONFLICT (media_id) DO UPDATE SET publicacion_id = EXCLUDED.publicacion_id,
                                         permalink = coalesce(EXCLUDED.permalink, comunicaciones.ig_media.permalink),
                                         updated_at = now();
  ELSIF p_permanente OR v_p.intentos >= 5 THEN
    UPDATE comunicaciones.ig_publicaciones
       SET estado = 'fallida', error = left(coalesce(p_error, 'Error sin detalle'), 1000), bloqueado_hasta = NULL,
           container_ids = coalesce(p_container_ids, container_ids)
     WHERE id = p_publicacion;
  ELSE
    UPDATE comunicaciones.ig_publicaciones
       SET estado = 'aprobada', error = left(p_error, 1000), bloqueado_hasta = NULL,
           container_ids = coalesce(p_container_ids, container_ids),
           proximo_intento = now() + (ARRAY[1, 5, 15, 60, 240])[greatest(least(v_p.intentos, 5), 1)] * interval '1 minute'
     WHERE id = p_publicacion;
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- RLS y permisos
-- ------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ig_cuentas', 'ig_publicaciones', 'ig_media', 'ig_metricas_media', 'ig_metricas_cuenta'] LOOP
    EXECUTE format('ALTER TABLE comunicaciones.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON comunicaciones.%I FOR SELECT TO authenticated USING (comunicaciones.puede_ver())',
                   t || '_lectura', t);
    EXECUTE format('REVOKE ALL ON comunicaciones.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON comunicaciones.%I TO authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON comunicaciones.%I TO service_role', t);
  END LOOP;
  FOREACH t IN ARRAY ARRAY['ig_cuentas', 'ig_publicaciones'] LOOP
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON comunicaciones.%I
                    FOR EACH ROW EXECUTE FUNCTION contabilidad._auditar()', t || '_auditoria', t);
  END LOOP;
END $$;

-- El token: RLS sin políticas y sin grants salvo service_role.
ALTER TABLE comunicaciones.ig_credenciales ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON comunicaciones.ig_credenciales FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON comunicaciones.ig_credenciales TO service_role;

REVOKE EXECUTE ON FUNCTION comunicaciones.puede_publicar_ig(), comunicaciones._exigir_publicacion_ig(),
  comunicaciones._exigir_servidor(), comunicaciones._urls_publicas(text[]), comunicaciones._config_ig_limite(),
  comunicaciones._ig_publicacion_valida(),
  comunicaciones.conectar_ig_cuenta(text, text, text, uuid, text, text, text[], timestamptz),
  comunicaciones.desconectar_ig_cuenta(uuid),
  comunicaciones.crear_ig_publicacion(uuid, text, text, text[], text, text, text, text, text),
  comunicaciones.aprobar_ig_publicacion(uuid, timestamptz), comunicaciones.cancelar_ig_publicacion(uuid),
  comunicaciones.reintentar_ig_publicacion(uuid), comunicaciones.tomar_ig_publicaciones(integer),
  comunicaciones.resultado_ig_publicacion(uuid, boolean, text, text, text[], text, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION comunicaciones.puede_publicar_ig(), comunicaciones._urls_publicas(text[]),
  comunicaciones.desconectar_ig_cuenta(uuid),
  comunicaciones.crear_ig_publicacion(uuid, text, text, text[], text, text, text, text, text),
  comunicaciones.aprobar_ig_publicacion(uuid, timestamptz), comunicaciones.cancelar_ig_publicacion(uuid),
  comunicaciones.reintentar_ig_publicacion(uuid)
  TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA comunicaciones TO service_role;
