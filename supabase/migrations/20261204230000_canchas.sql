-- ============================================================
-- Canchas: sedes, canchas, reservas (sueltas y en serie) y bloqueos
--
-- * Solo reserva gente del club desde el panel; no hay cobro.
-- * La base garantiza que no haya dos reservas confirmadas superpuestas
--   en la misma cancha (EXCLUDE con btree_gist) y que cada reserva caiga
--   en un día hábil, dentro del horario, alineada a los turnos de su sede
--   y fuera de los bloqueos (puntuales o semanales, de la cancha o de toda
--   la sede). Reservas y bloqueos de una sede se serializan con un lock.
-- * Las sedes, su horario y su plano (jsonb) son datos: una sede nueva
--   (Cupra) se carga sin tocar código.
-- * Permisos: super_admin y secretaría gestionan todo; los representantes
--   reservan y cancelan para su disciplina; el resto del panel solo ve.
-- * Hora de Montevideo (America/Montevideo).
-- Ver docs/canchas.md.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS btree_gist WITH SCHEMA extensions;

CREATE SCHEMA canchas;
GRANT USAGE ON SCHEMA canchas TO authenticated, service_role;

-- ------------------------------------------------------------
-- Permisos
-- ------------------------------------------------------------
CREATE FUNCTION canchas.puede_gestionar() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT contabilidad._tiene_rol(ARRAY['super_admin', 'secretaria']);
$$;

-- Todos los roles del panel ven las canchas.
CREATE FUNCTION canchas.puede_ver() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT contabilidad._tiene_rol(ARRAY['super_admin', 'secretaria', 'tesorero', 'tienda', 'comision_fiscal',
                                       'eventos', 'scanner', 'representante_disciplina']);
$$;

-- Migraciones, seeds y service_role (sin JWT de usuario).
CREATE FUNCTION canchas._es_servidor() RETURNS boolean
LANGUAGE sql STABLE SET search_path = '' AS $$
  SELECT v IS NULL OR v = '' OR (v::jsonb ->> 'role') = 'service_role'
  FROM (SELECT current_setting('request.jwt.claims', true) AS v) s
$$;

CREATE FUNCTION canchas._exigir_gestion() RETURNS void
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT socios._exigir(ARRAY['secretaria']) $$;

CREATE FUNCTION canchas._exigir_ver() RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT canchas._es_servidor() AND NOT canchas.puede_ver() THEN
    RAISE EXCEPTION 'No autorizado' USING ERRCODE = '42501';
  END IF;
END;
$$;

-- ¿Puede reservar (o cancelar) para esta disciplina? Gestión: cualquiera,
-- también sin disciplina. Representante: solo la suya.
CREATE FUNCTION canchas._puede_reservar(p_disciplina integer) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT canchas._es_servidor() OR canchas.puede_gestionar()
      OR (p_disciplina IS NOT NULL AND socios._es_representante(p_disciplina))
$$;

CREATE FUNCTION canchas._exigir_reserva(p_disciplina integer) RETURNS void
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF canchas._puede_reservar(p_disciplina) THEN
    RETURN;
  END IF;
  IF p_disciplina IS NULL AND EXISTS (SELECT 1 FROM socios.representantes
                                      WHERE perfil_id = auth.uid() AND activo AND acceso_panel) THEN
    RAISE EXCEPTION 'Elegí la disciplina para la que reservás' USING ERRCODE = '42501';
  END IF;
  RAISE EXCEPTION 'Solo podés reservar y cancelar para tu disciplina' USING ERRCODE = '42501';
END;
$$;

-- Reservas y bloqueos de una misma sede no corren a la vez.
CREATE FUNCTION canchas._bloquear_sede(p_sede uuid) RETURNS void
LANGUAGE sql VOLATILE SET search_path = '' AS $$
  SELECT pg_advisory_xact_lock(hashtextextended('canchas.sede:' || p_sede::text, 0))
$$;

-- ------------------------------------------------------------
-- Fechas (hora de Montevideo)
-- ------------------------------------------------------------
CREATE FUNCTION canchas._local(p timestamptz) RETURNS timestamp
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT p AT TIME ZONE 'America/Montevideo' $$;

CREATE FUNCTION canchas._instante(p_fecha date, p_hora time) RETURNS timestamptz
LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT (p_fecha + p_hora) AT TIME ZONE 'America/Montevideo' $$;

CREATE FUNCTION canchas._dias_validos(p smallint[]) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT p IS NOT NULL AND cardinality(p) BETWEEN 1 AND 7 AND array_position(p, NULL) IS NULL
     AND p <@ ARRAY[1, 2, 3, 4, 5, 6, 7]::smallint[]
$$;

-- Fechas (y su instante de inicio y fin) de un patrón semanal en un rango.
CREATE FUNCTION canchas._ocurrencias(p_dias smallint[], p_hora_inicio time, p_hora_fin time, p_desde date, p_hasta date)
RETURNS TABLE (fecha date, inicio timestamptz, fin timestamptz)
LANGUAGE sql STABLE SET search_path = '' AS $$
  -- (fecha + 24:00 es el fin del día.)
  SELECT d::date, canchas._instante(d::date, p_hora_inicio), canchas._instante(d::date, p_hora_fin)
  FROM generate_series(p_desde::timestamp, p_hasta::timestamp, interval '1 day') d
  WHERE p_desde <= p_hasta AND extract(isodow FROM d)::smallint = ANY (p_dias)
$$;

-- ------------------------------------------------------------
-- Plano
-- ------------------------------------------------------------
-- {viewBox: "0 0 W H", elementos: [{tipo: cancha|zona|etiqueta, codigo?, x, y, w, h, texto?}]}
CREATE FUNCTION canchas._plano_valido(p jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_typeof(p), '') = 'object'
     AND coalesce(p ->> 'viewBox', '') ~ '^0 0 [1-9][0-9]{1,4} [1-9][0-9]{1,4}$'
     AND coalesce(jsonb_typeof(p -> 'elementos'), '') = 'array'
     AND NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(p -> 'elementos') e
       WHERE coalesce(jsonb_typeof(e), '') <> 'object'
          OR coalesce(e ->> 'tipo', '') NOT IN ('cancha', 'zona', 'etiqueta')
          OR EXISTS (SELECT 1 FROM unnest(ARRAY['x', 'y', 'w', 'h']) k
                     WHERE coalesce(jsonb_typeof(e -> k), '') <> 'number')
          OR CASE WHEN jsonb_typeof(e -> 'w') = 'number' AND jsonb_typeof(e -> 'h') = 'number'
                  THEN (e ->> 'w')::numeric <= 0 OR (e ->> 'h')::numeric <= 0 ELSE true END
          OR (e ->> 'tipo' = 'cancha' AND coalesce(btrim(e ->> 'codigo'), '') = '')
          OR (e ->> 'tipo' = 'etiqueta' AND coalesce(btrim(e ->> 'texto'), '') = '')
     )
$$;

-- ------------------------------------------------------------
-- Tablas
-- ------------------------------------------------------------
CREATE TABLE canchas.sedes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0),
  direccion text,
  hora_apertura time NOT NULL DEFAULT '19:00',
  hora_cierre time NOT NULL DEFAULT '22:00',
  duracion_turno_min smallint NOT NULL DEFAULT 60 CHECK (duracion_turno_min BETWEEN 15 AND 240),
  -- ISO: 1 = lunes … 7 = domingo.
  dias_habiles smallint[] NOT NULL DEFAULT '{1,2,3,4,5}' CHECK (canchas._dias_validos(dias_habiles)),
  plano jsonb NOT NULL DEFAULT '{"viewBox": "0 0 680 360", "elementos": []}' CHECK (canchas._plano_valido(plano)),
  orden smallint NOT NULL DEFAULT 0,
  activa boolean NOT NULL DEFAULT true,
  updated_by uuid DEFAULT contabilidad._usuario(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_cierre > hora_apertura),
  -- El horario se parte en turnos enteros.
  CHECK ((extract(epoch FROM hora_cierre - hora_apertura) / 60)::integer % duracion_turno_min = 0)
);
CREATE UNIQUE INDEX sedes_nombre ON canchas.sedes (lower(btrim(nombre)));

CREATE TABLE canchas.canchas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES canchas.sedes (id) ON DELETE RESTRICT,
  -- Se une al plano de la sede (elemento tipo cancha con el mismo código).
  codigo text NOT NULL CHECK (codigo ~ '^[A-Z0-9][A-Z0-9-]{0,11}$'),
  nombre text NOT NULL CHECK (length(btrim(nombre)) > 0),
  superficie text NOT NULL CHECK (superficie IN ('pasto_sintetico', 'hormigon', 'parquet', 'otro')),
  cubierta boolean NOT NULL DEFAULT true,
  deportes text[] NOT NULL DEFAULT '{}'
    CHECK (deportes <@ ARRAY['futbol', 'hockey', 'basquet', 'voley', 'handball']),
  equipamiento text[] NOT NULL DEFAULT '{}',
  notas text,
  orden smallint NOT NULL DEFAULT 0,
  activa boolean NOT NULL DEFAULT true,
  updated_by uuid DEFAULT contabilidad._usuario(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (sede_id, codigo)
);

-- Reservas recurrentes (entrenamientos de la temporada).
CREATE TABLE canchas.series (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cancha_id uuid NOT NULL REFERENCES canchas.canchas (id) ON DELETE RESTRICT,
  disciplina_id integer REFERENCES public.disciplinas (id) ON DELETE RESTRICT,
  motivo text,
  dias smallint[] NOT NULL CHECK (canchas._dias_validos(dias)),
  hora_inicio time NOT NULL,
  hora_fin time NOT NULL,
  desde date NOT NULL,
  hasta date NOT NULL,
  notas text,
  estado text NOT NULL DEFAULT 'activa' CHECK (estado IN ('activa', 'cancelada')),
  creada_por uuid DEFAULT contabilidad._usuario(),
  creada_por_nombre text,
  cancelada_por uuid,
  cancelada_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_fin > hora_inicio),
  CHECK (hasta >= desde AND hasta <= desde + 400),
  CHECK (disciplina_id IS NOT NULL OR length(btrim(coalesce(motivo, ''))) > 0),
  CHECK ((estado = 'cancelada') = (cancelada_at IS NOT NULL))
);
CREATE INDEX series_cancha_idx ON canchas.series (cancha_id);
CREATE INDEX series_disciplina_idx ON canchas.series (disciplina_id);

CREATE TABLE canchas.reservas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cancha_id uuid NOT NULL REFERENCES canchas.canchas (id) ON DELETE RESTRICT,
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  disciplina_id integer REFERENCES public.disciplinas (id) ON DELETE RESTRICT,
  motivo text,
  estado text NOT NULL DEFAULT 'confirmada' CHECK (estado IN ('confirmada', 'cancelada')),
  serie_id uuid REFERENCES canchas.series (id) ON DELETE RESTRICT,
  notas text,
  reservado_por uuid DEFAULT contabilidad._usuario(),
  reservado_por_nombre text,
  cancelada_por uuid,
  cancelada_por_nombre text,
  cancelada_at timestamptz,
  motivo_cancelacion text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fin > inicio),
  CHECK (disciplina_id IS NOT NULL OR length(btrim(coalesce(motivo, ''))) > 0),
  CHECK ((estado = 'cancelada') = (cancelada_at IS NOT NULL)),
  -- Lo que garantiza la base: dos reservas confirmadas de la misma cancha
  -- nunca se pisan.
  CONSTRAINT reservas_sin_superposicion
    EXCLUDE USING gist (cancha_id WITH =, tstzrange(inicio, fin, '[)') WITH &&) WHERE (estado = 'confirmada')
);
CREATE INDEX reservas_inicio_idx ON canchas.reservas (inicio);
CREATE INDEX reservas_serie_idx ON canchas.reservas (serie_id) WHERE serie_id IS NOT NULL;
CREATE INDEX reservas_disciplina_idx ON canchas.reservas (disciplina_id);

CREATE TABLE canchas.bloqueos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES canchas.sedes (id) ON DELETE CASCADE,
  -- NULL: toda la sede.
  cancha_id uuid REFERENCES canchas.canchas (id) ON DELETE CASCADE,
  inicio timestamptz NOT NULL,
  fin timestamptz NOT NULL,
  tipo text NOT NULL DEFAULT 'colegio' CHECK (tipo IN ('colegio', 'mantenimiento', 'evento', 'otro')),
  motivo text NOT NULL CHECK (length(btrim(motivo)) > 0),
  creado_por uuid DEFAULT contabilidad._usuario(),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fin > inicio)
);
CREATE INDEX bloqueos_sede_idx ON canchas.bloqueos USING gist (sede_id, tstzrange(inicio, fin, '[)'));

-- Bloqueos semanales (alquileres fijos del Colegio Seminario).
CREATE TABLE canchas.bloqueos_recurrentes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sede_id uuid NOT NULL REFERENCES canchas.sedes (id) ON DELETE CASCADE,
  cancha_id uuid REFERENCES canchas.canchas (id) ON DELETE CASCADE,
  dias smallint[] NOT NULL CHECK (canchas._dias_validos(dias)),
  hora_inicio time NOT NULL,
  hora_fin time NOT NULL,
  desde date NOT NULL,
  -- NULL: sin fin.
  hasta date,
  tipo text NOT NULL DEFAULT 'colegio' CHECK (tipo IN ('colegio', 'mantenimiento', 'evento', 'otro')),
  motivo text NOT NULL CHECK (length(btrim(motivo)) > 0),
  activo boolean NOT NULL DEFAULT true,
  creado_por uuid DEFAULT contabilidad._usuario(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (hora_fin > hora_inicio),
  CHECK (hasta IS NULL OR hasta >= desde)
);
CREATE INDEX bloqueos_recurrentes_sede_idx ON canchas.bloqueos_recurrentes (sede_id) WHERE activo;

-- ------------------------------------------------------------
-- Disponibilidad
-- ------------------------------------------------------------
-- Bloqueos de una sede en un rango de días (los semanales, expandidos).
CREATE FUNCTION canchas._bloqueos_en(p_sede uuid, p_desde date, p_hasta date)
RETURNS TABLE (bloqueo_id uuid, recurrente boolean, cancha_id uuid, inicio timestamptz, fin timestamptz,
               tipo text, motivo text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT b.id, false, b.cancha_id, b.inicio, b.fin, b.tipo, b.motivo
  FROM canchas.bloqueos b
  WHERE b.sede_id = p_sede
    AND tstzrange(b.inicio, b.fin, '[)') && tstzrange(canchas._instante(p_desde, '00:00'),
                                                     canchas._instante(p_hasta + 1, '00:00'), '[)')
  UNION ALL
  SELECT r.id, true, r.cancha_id, o.inicio, o.fin, r.tipo, r.motivo
  FROM canchas.bloqueos_recurrentes r
  CROSS JOIN LATERAL canchas._ocurrencias(r.dias, r.hora_inicio, r.hora_fin,
                                          greatest(r.desde, p_desde), least(coalesce(r.hasta, p_hasta), p_hasta)) o
  WHERE r.sede_id = p_sede AND r.activo
$$;

-- ¿El horario de la sede admite [inicio, fin)? (día hábil, apertura a
-- cierre, alineado a los turnos). Recibe la fila de la sede para poder
-- validar un cambio de horario antes de guardarlo.
CREATE FUNCTION canchas._problema_horario(s canchas.sedes, p_inicio timestamptz, p_fin timestamptz) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_dia date := canchas._local(p_inicio)::date;
  v_desde interval := canchas._local(p_inicio) - v_dia::timestamp;
  v_hasta interval := canchas._local(p_fin) - v_dia::timestamp;
  v_turno integer := s.duracion_turno_min * 60;
BEGIN
  IF p_fin <= p_inicio THEN
    RETURN 'El fin tiene que ser posterior al inicio';
  END IF;
  IF NOT s.activa THEN
    RETURN format('La sede %s no está habilitada', s.nombre);
  END IF;
  IF NOT (extract(isodow FROM v_dia)::smallint = ANY (s.dias_habiles)) THEN
    RETURN format('%s está cerrado ese día', s.nombre);
  END IF;
  IF v_desde < s.hora_apertura - time '00:00' OR v_hasta > s.hora_cierre - time '00:00' THEN
    RETURN format('Fuera del horario de %s (%s a %s)', s.nombre, to_char(s.hora_apertura, 'HH24:MI'),
                  to_char(s.hora_cierre, 'HH24:MI'));
  END IF;
  IF extract(epoch FROM v_desde - (s.hora_apertura - time '00:00'))::integer % v_turno <> 0
     OR extract(epoch FROM p_fin - p_inicio)::integer % v_turno <> 0 THEN
    RETURN format('La reserva tiene que coincidir con los turnos de %s minutos', s.duracion_turno_min);
  END IF;
  RETURN NULL;
END;
$$;

-- Qué impide reservar la cancha en [inicio, fin): codigo 'cerrada' o
-- 'bloqueada' y un mensaje para leer; nada si se puede.
CREATE FUNCTION canchas._problema_turno(p_cancha uuid, p_inicio timestamptz, p_fin timestamptz,
                                        OUT codigo text, OUT mensaje text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c canchas.canchas;
  v_s canchas.sedes;
  v_b record;
BEGIN
  SELECT * INTO v_c FROM canchas.canchas WHERE id = p_cancha;
  IF NOT FOUND THEN
    codigo := 'cerrada'; mensaje := 'La cancha no existe';
    RETURN;
  END IF;
  SELECT * INTO v_s FROM canchas.sedes WHERE id = v_c.sede_id;
  IF NOT v_c.activa THEN
    codigo := 'cerrada'; mensaje := format('La cancha %s no está habilitada', v_c.codigo);
    RETURN;
  END IF;
  mensaje := canchas._problema_horario(v_s, p_inicio, p_fin);
  IF mensaje IS NOT NULL THEN
    codigo := 'cerrada';
    RETURN;
  END IF;
  SELECT b.motivo, b.cancha_id INTO v_b
  FROM canchas._bloqueos_en(v_s.id, canchas._local(p_inicio)::date, canchas._local(p_fin)::date) b
  WHERE (b.cancha_id IS NULL OR b.cancha_id = p_cancha)
    AND tstzrange(b.inicio, b.fin, '[)') && tstzrange(p_inicio, p_fin, '[)')
  ORDER BY b.inicio
  LIMIT 1;
  IF FOUND THEN
    codigo := 'bloqueada';
    mensaje := format('%s está bloqueada: %s', CASE WHEN v_b.cancha_id IS NULL THEN v_s.nombre ELSE v_c.codigo END,
                      v_b.motivo);
  END IF;
END;
$$;

-- "G1 · jueves 4/12 · 20:00 a 21:00"
CREATE FUNCTION canchas._describir(p_cancha uuid, p_inicio timestamptz, p_fin timestamptz) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT c.codigo || ' · '
         || (ARRAY['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'])
              [extract(isodow FROM canchas._local(p_inicio))::integer]
         || ' ' || to_char(canchas._local(p_inicio), 'FMDD/FMMM') || ' · '
         || to_char(canchas._local(p_inicio), 'HH24:MI') || ' a ' || to_char(canchas._local(p_fin), 'HH24:MI')
  FROM canchas.canchas c WHERE c.id = p_cancha
$$;

CREATE FUNCTION canchas._quien(p_disciplina integer, p_motivo text) RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT coalesce((SELECT d.nombre::text FROM public.disciplinas d WHERE d.id = p_disciplina), nullif(btrim(p_motivo), ''),
                  'otra reserva')
$$;

-- ------------------------------------------------------------
-- Reglas (triggers)
-- ------------------------------------------------------------
CREATE FUNCTION canchas._sede_valida() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
  v_ej text;
BEGIN
  NEW.updated_at := now();
  NEW.updated_by := contabilidad._usuario();
  IF (NEW.hora_apertura, NEW.hora_cierre, NEW.duracion_turno_min, NEW.dias_habiles, NEW.activa)
     IS DISTINCT FROM (OLD.hora_apertura, OLD.hora_cierre, OLD.duracion_turno_min, OLD.dias_habiles, OLD.activa) THEN
    PERFORM canchas._bloquear_sede(NEW.id);
    SELECT count(*), min(canchas._describir(r.cancha_id, r.inicio, r.fin)) INTO v_n, v_ej
    FROM canchas.reservas r JOIN canchas.canchas c ON c.id = r.cancha_id
    WHERE c.sede_id = NEW.id AND r.estado = 'confirmada' AND r.fin > now()
      AND canchas._problema_horario(NEW, r.inicio, r.fin) IS NOT NULL;
    IF v_n > 0 THEN
      RAISE EXCEPTION 'Hay % reserva(s) futura(s) que quedarían fuera del nuevo horario (por ejemplo %). Cancelalas primero.',
        v_n, v_ej;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER sedes_valida BEFORE UPDATE ON canchas.sedes
  FOR EACH ROW EXECUTE FUNCTION canchas._sede_valida();

CREATE FUNCTION canchas._cancha_valida() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_n integer;
BEGIN
  NEW.codigo := upper(btrim(NEW.codigo));
  NEW.nombre := btrim(NEW.nombre);
  -- Sin repetidos ni vacíos, en el orden en que se cargaron.
  NEW.equipamiento := ARRAY(SELECT btrim(e) FROM unnest(NEW.equipamiento) WITH ORDINALITY AS x (e, n)
                            WHERE btrim(coalesce(e, '')) <> '' GROUP BY btrim(e) ORDER BY min(n));
  NEW.deportes := ARRAY(SELECT d FROM unnest(NEW.deportes) WITH ORDINALITY AS x (d, n)
                        WHERE d IS NOT NULL GROUP BY d ORDER BY min(n));
  IF TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
    NEW.updated_by := contabilidad._usuario();
    IF NEW.sede_id <> OLD.sede_id AND (EXISTS (SELECT 1 FROM canchas.reservas WHERE cancha_id = OLD.id)
                                        OR EXISTS (SELECT 1 FROM canchas.series WHERE cancha_id = OLD.id)) THEN
      RAISE EXCEPTION 'Una cancha con reservas no cambia de sede';
    END IF;
    IF OLD.activa AND NOT NEW.activa THEN
      PERFORM canchas._bloquear_sede(NEW.sede_id);
      SELECT count(*) INTO v_n FROM canchas.reservas
      WHERE cancha_id = NEW.id AND estado = 'confirmada' AND fin > now();
      IF v_n > 0 THEN
        RAISE EXCEPTION 'La cancha % tiene % reserva(s) futura(s). Cancelalas antes de desactivarla.', NEW.codigo, v_n;
      END IF;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER canchas_valida BEFORE INSERT OR UPDATE ON canchas.canchas
  FOR EACH ROW EXECUTE FUNCTION canchas._cancha_valida();

-- Reservas: nacen confirmadas y válidas; después solo se cancelan (o
-- cambian sus notas). No se borran.
CREATE FUNCTION canchas._reserva_valida() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_sede uuid;
  v_p record;
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Las reservas no se borran: se cancelan';
  END IF;
  NEW.motivo := nullif(btrim(NEW.motivo), '');
  NEW.notas := nullif(btrim(NEW.notas), '');
  IF TG_OP = 'UPDATE' THEN
    IF (NEW.cancha_id, NEW.inicio, NEW.fin, NEW.disciplina_id, NEW.motivo, NEW.serie_id, NEW.reservado_por,
        NEW.reservado_por_nombre, NEW.created_at)
       IS DISTINCT FROM (OLD.cancha_id, OLD.inicio, OLD.fin, OLD.disciplina_id, OLD.motivo, OLD.serie_id,
                         OLD.reservado_por, OLD.reservado_por_nombre, OLD.created_at) THEN
      RAISE EXCEPTION 'Una reserva no cambia de cancha ni de horario: cancelala y hacé otra';
    END IF;
    IF OLD.estado = 'cancelada' AND NEW.estado <> 'cancelada' THEN
      RAISE EXCEPTION 'Una reserva cancelada no se reactiva';
    END IF;
    NEW.updated_at := now();
    RETURN NEW;
  END IF;

  -- INSERT
  IF NEW.estado <> 'confirmada' THEN
    RAISE EXCEPTION 'Una reserva nace confirmada';
  END IF;
  SELECT sede_id INTO v_sede FROM canchas.canchas WHERE id = NEW.cancha_id;
  IF v_sede IS NULL THEN
    RAISE EXCEPTION 'La cancha no existe';
  END IF;
  PERFORM canchas._bloquear_sede(v_sede);
  IF NOT canchas._es_servidor() AND NEW.fin <= now() THEN
    RAISE EXCEPTION 'Ese turno ya pasó';
  END IF;
  SELECT * INTO v_p FROM canchas._problema_turno(NEW.cancha_id, NEW.inicio, NEW.fin);
  IF v_p.codigo IS NOT NULL THEN
    RAISE EXCEPTION '%', v_p.mensaje;
  END IF;
  NEW.reservado_por_nombre := coalesce(NEW.reservado_por_nombre, socios._nombre_usuario(), 'Sistema');
  NEW.cancelada_at := NULL;
  NEW.cancelada_por := NULL;
  NEW.cancelada_por_nombre := NULL;
  NEW.motivo_cancelacion := NULL;
  RETURN NEW;
END;
$$;
CREATE TRIGGER reservas_valida BEFORE INSERT OR UPDATE OR DELETE ON canchas.reservas
  FOR EACH ROW EXECUTE FUNCTION canchas._reserva_valida();

-- Bloqueos: la sede sale de la cancha.
CREATE FUNCTION canchas._bloqueo_sede() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  NEW.motivo := btrim(NEW.motivo);
  IF NEW.cancha_id IS NOT NULL THEN
    SELECT sede_id INTO NEW.sede_id FROM canchas.canchas WHERE id = NEW.cancha_id;
  END IF;
  IF TG_TABLE_NAME = 'bloqueos_recurrentes' AND TG_OP = 'UPDATE' THEN
    NEW.updated_at := now();
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER bloqueos_sede BEFORE INSERT OR UPDATE ON canchas.bloqueos
  FOR EACH ROW EXECUTE FUNCTION canchas._bloqueo_sede();
CREATE TRIGGER bloqueos_recurrentes_sede BEFORE INSERT OR UPDATE ON canchas.bloqueos_recurrentes
  FOR EACH ROW EXECUTE FUNCTION canchas._bloqueo_sede();

-- ------------------------------------------------------------
-- Reservas (RPC)
-- ------------------------------------------------------------
CREATE FUNCTION canchas.reservar(
  p_cancha uuid, p_inicio timestamptz, p_fin timestamptz,
  p_disciplina integer DEFAULT NULL, p_motivo text DEFAULT NULL, p_notas text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_id uuid;
  v_otra record;
BEGIN
  PERFORM canchas._exigir_reserva(p_disciplina);
  IF p_disciplina IS NULL AND nullif(btrim(p_motivo), '') IS NULL THEN
    RAISE EXCEPTION 'Indicá la disciplina o el motivo de la reserva';
  END IF;
  BEGIN
    INSERT INTO canchas.reservas (cancha_id, inicio, fin, disciplina_id, motivo, notas)
    VALUES (p_cancha, p_inicio, p_fin, p_disciplina, p_motivo, p_notas)
    RETURNING id INTO v_id;
  EXCEPTION WHEN exclusion_violation THEN
    SELECT r.inicio, r.fin, r.disciplina_id, r.motivo INTO v_otra FROM canchas.reservas r
    WHERE r.cancha_id = p_cancha AND r.estado = 'confirmada'
      AND tstzrange(r.inicio, r.fin, '[)') && tstzrange(p_inicio, p_fin, '[)')
    ORDER BY r.inicio LIMIT 1;
    RAISE EXCEPTION 'Ya está reservada: % (%)', canchas._describir(p_cancha, v_otra.inicio, v_otra.fin),
      canchas._quien(v_otra.disciplina_id, v_otra.motivo)
      USING ERRCODE = '23P01';
  END;
  RETURN v_id;
END;
$$;

CREATE FUNCTION canchas._cancelar(p_reserva uuid, p_motivo text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  UPDATE canchas.reservas
     SET estado = 'cancelada', cancelada_at = now(), cancelada_por = contabilidad._usuario(),
         cancelada_por_nombre = coalesce(socios._nombre_usuario(), 'Sistema'),
         motivo_cancelacion = nullif(btrim(p_motivo), '')
   WHERE id = p_reserva AND estado = 'confirmada';
$$;

-- Cancela una fecha (también una de una serie: la serie sigue).
CREATE FUNCTION canchas.cancelar_reserva(p_reserva uuid, p_motivo text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_r canchas.reservas;
BEGIN
  SELECT * INTO v_r FROM canchas.reservas WHERE id = p_reserva FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La reserva no existe';
  END IF;
  PERFORM canchas._exigir_reserva(v_r.disciplina_id);
  IF v_r.estado = 'cancelada' THEN
    RAISE EXCEPTION 'La reserva ya estaba cancelada';
  END IF;
  IF v_r.fin <= now() AND NOT (canchas._es_servidor() OR canchas.puede_gestionar()) THEN
    RAISE EXCEPTION 'Esa reserva ya pasó';
  END IF;
  PERFORM canchas._cancelar(p_reserva, p_motivo);
END;
$$;

-- Fechas de una serie y si se pueden reservar.
CREATE FUNCTION canchas._fechas_serie(p_cancha uuid, p_dias smallint[], p_hora_inicio time, p_hora_fin time,
                                      p_desde date, p_hasta date)
RETURNS TABLE (fecha date, inicio timestamptz, fin timestamptz, estado text, detalle text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  o record;
  v_p record;
  v_otra record;
BEGIN
  IF NOT canchas._dias_validos(p_dias) THEN
    RAISE EXCEPTION 'Elegí al menos un día de la semana';
  END IF;
  IF p_hora_inicio IS NULL OR p_hora_fin IS NULL OR p_hora_fin <= p_hora_inicio THEN
    RAISE EXCEPTION 'El horario no es válido';
  END IF;
  IF p_desde IS NULL OR p_hasta IS NULL OR p_hasta < p_desde THEN
    RAISE EXCEPTION 'El período no es válido';
  END IF;
  IF p_hasta > p_desde + 400 THEN
    RAISE EXCEPTION 'Una serie dura como máximo 400 días';
  END IF;
  FOR o IN SELECT * FROM canchas._ocurrencias(p_dias, p_hora_inicio, p_hora_fin, p_desde, p_hasta) ORDER BY 1 LOOP
    fecha := o.fecha; inicio := o.inicio; fin := o.fin; estado := 'libre'; detalle := NULL;
    IF o.fin <= now() THEN
      estado := 'pasada'; detalle := 'Ya pasó';
    ELSE
      SELECT * INTO v_p FROM canchas._problema_turno(p_cancha, o.inicio, o.fin);
      IF v_p.codigo IS NOT NULL THEN
        estado := v_p.codigo; detalle := v_p.mensaje;
      ELSE
        SELECT r.disciplina_id, r.motivo INTO v_otra FROM canchas.reservas r
        WHERE r.cancha_id = p_cancha AND r.estado = 'confirmada'
          AND tstzrange(r.inicio, r.fin, '[)') && tstzrange(o.inicio, o.fin, '[)')
        LIMIT 1;
        IF FOUND THEN
          estado := 'ocupada'; detalle := 'Reservada: ' || canchas._quien(v_otra.disciplina_id, v_otra.motivo);
        END IF;
      END IF;
    END IF;
    RETURN NEXT;
  END LOOP;
END;
$$;

CREATE FUNCTION canchas.previsualizar_serie(p_cancha uuid, p_dias smallint[], p_hora_inicio time, p_hora_fin time,
                                            p_desde date, p_hasta date)
RETURNS TABLE (fecha date, inicio timestamptz, fin timestamptz, estado text, detalle text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM canchas._exigir_ver();
  RETURN QUERY SELECT * FROM canchas._fechas_serie(p_cancha, p_dias, p_hora_inicio, p_hora_fin, p_desde, p_hasta);
END;
$$;

-- Crea la serie y sus reservas. Si alguna fecha futura choca (ocupada,
-- bloqueada o cerrada) falla con la lista, salvo p_omitir_conflictos:
-- entonces crea las libres y devuelve las omitidas.
CREATE FUNCTION canchas.crear_serie(
  p_cancha uuid, p_dias smallint[], p_hora_inicio time, p_hora_fin time, p_desde date, p_hasta date,
  p_disciplina integer DEFAULT NULL, p_motivo text DEFAULT NULL, p_notas text DEFAULT NULL,
  p_omitir_conflictos boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_sede uuid;
  v_serie uuid;
  v_conflictos jsonb;
  v_n integer;
BEGIN
  PERFORM canchas._exigir_reserva(p_disciplina);
  IF p_disciplina IS NULL AND nullif(btrim(p_motivo), '') IS NULL THEN
    RAISE EXCEPTION 'Indicá la disciplina o el motivo de la serie';
  END IF;
  SELECT sede_id INTO v_sede FROM canchas.canchas WHERE id = p_cancha;
  IF v_sede IS NULL THEN
    RAISE EXCEPTION 'La cancha no existe';
  END IF;
  PERFORM canchas._bloquear_sede(v_sede);

  -- Con la sede bloqueada, las fechas no cambian entre esta lectura y la carga.
  SELECT coalesce(jsonb_agg(jsonb_build_object('fecha', f.fecha, 'estado', f.estado, 'detalle', f.detalle)
                            ORDER BY f.fecha) FILTER (WHERE f.estado NOT IN ('libre', 'pasada')), '[]'),
         count(*) FILTER (WHERE f.estado = 'libre')
  INTO v_conflictos, v_n
  FROM canchas._fechas_serie(p_cancha, p_dias, p_hora_inicio, p_hora_fin, p_desde, p_hasta) f;
  IF v_n = 0 THEN
    RAISE EXCEPTION 'No hay ninguna fecha libre para esa serie';
  END IF;
  IF jsonb_array_length(v_conflictos) > 0 AND NOT p_omitir_conflictos THEN
    RAISE EXCEPTION 'Hay % fecha(s) con conflicto (la primera: % — %)', jsonb_array_length(v_conflictos),
      to_char((v_conflictos -> 0 ->> 'fecha')::date, 'DD/MM/YYYY'), v_conflictos -> 0 ->> 'detalle'
      USING ERRCODE = '23P01';
  END IF;

  INSERT INTO canchas.series (cancha_id, disciplina_id, motivo, dias, hora_inicio, hora_fin, desde, hasta, notas,
                              creada_por_nombre)
  VALUES (p_cancha, p_disciplina, nullif(btrim(p_motivo), ''), p_dias, p_hora_inicio, p_hora_fin, p_desde, p_hasta,
          nullif(btrim(p_notas), ''), coalesce(socios._nombre_usuario(), 'Sistema'))
  RETURNING id INTO v_serie;

  INSERT INTO canchas.reservas (cancha_id, inicio, fin, disciplina_id, motivo, notas, serie_id)
  SELECT p_cancha, f.inicio, f.fin, p_disciplina, p_motivo, p_notas, v_serie
  FROM canchas._fechas_serie(p_cancha, p_dias, p_hora_inicio, p_hora_fin, p_desde, p_hasta) f
  WHERE f.estado = 'libre' ORDER BY f.inicio;
  GET DIAGNOSTICS v_n = ROW_COUNT;

  RETURN jsonb_build_object('serie_id', v_serie, 'creadas', v_n, 'omitidas', v_conflictos);
END;
$$;

-- Cancela las reservas futuras de la serie desde una fecha (por defecto,
-- hoy). Si es desde el principio, la serie queda cancelada; si no, se
-- acorta hasta el día anterior.
CREATE FUNCTION canchas.cancelar_serie(p_serie uuid, p_desde date DEFAULT NULL, p_motivo text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_s canchas.series;
  v_desde date := coalesce(p_desde, contabilidad._hoy());
  v_n integer := 0;
  v_r uuid;
BEGIN
  SELECT * INTO v_s FROM canchas.series WHERE id = p_serie FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'La serie no existe';
  END IF;
  PERFORM canchas._exigir_reserva(v_s.disciplina_id);
  IF v_s.estado = 'cancelada' THEN
    RAISE EXCEPTION 'La serie ya estaba cancelada';
  END IF;
  FOR v_r IN SELECT id FROM canchas.reservas
             WHERE serie_id = p_serie AND estado = 'confirmada' AND fin > now()
               AND canchas._local(inicio)::date >= v_desde LOOP
    PERFORM canchas._cancelar(v_r, coalesce(nullif(btrim(p_motivo), ''), 'Serie cancelada'));
    v_n := v_n + 1;
  END LOOP;
  IF v_desde <= v_s.desde THEN
    UPDATE canchas.series SET estado = 'cancelada', cancelada_at = now(), cancelada_por = contabilidad._usuario()
    WHERE id = p_serie;
  ELSIF v_desde <= v_s.hasta THEN
    UPDATE canchas.series SET hasta = v_desde - 1 WHERE id = p_serie;
  END IF;
  RETURN v_n;
END;
$$;

-- ------------------------------------------------------------
-- Bloqueos (RPC, gestión)
-- ------------------------------------------------------------
-- Reservas futuras confirmadas que caen en un bloqueo: o falla, o se
-- cancelan (p_cancelar).
CREATE FUNCTION canchas._resolver_conflictos(p_ids uuid[], p_motivo text, p_cancelar boolean) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ej text;
  v_id uuid;
BEGIN
  IF coalesce(cardinality(p_ids), 0) = 0 THEN
    RETURN 0;
  END IF;
  IF NOT p_cancelar THEN
    SELECT string_agg(canchas._describir(r.cancha_id, r.inicio, r.fin) || ' (' || canchas._quien(r.disciplina_id, r.motivo) || ')',
                      '; ' ORDER BY r.inicio)
    INTO v_ej FROM (SELECT * FROM canchas.reservas WHERE id = ANY (p_ids) ORDER BY inicio LIMIT 3) r;
    RAISE EXCEPTION 'Hay % reserva(s) en ese horario: %. Confirmá si querés cancelarlas.', cardinality(p_ids),
      v_ej || CASE WHEN cardinality(p_ids) > 3 THEN '…' ELSE '' END
      USING ERRCODE = '23P01';
  END IF;
  FOREACH v_id IN ARRAY p_ids LOOP
    PERFORM canchas._cancelar(v_id, 'Bloqueo: ' || p_motivo);
  END LOOP;
  RETURN cardinality(p_ids);
END;
$$;

CREATE FUNCTION canchas.crear_bloqueo(
  p_sede uuid, p_cancha uuid, p_inicio timestamptz, p_fin timestamptz, p_tipo text, p_motivo text,
  p_cancelar_conflictos boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_sede uuid := p_sede;
  v_ids uuid[];
  v_n integer;
  v_id uuid;
BEGIN
  PERFORM canchas._exigir_gestion();
  IF p_cancha IS NOT NULL THEN
    SELECT sede_id INTO v_sede FROM canchas.canchas WHERE id = p_cancha;
    IF v_sede IS NULL OR (p_sede IS NOT NULL AND v_sede <> p_sede) THEN
      RAISE EXCEPTION 'La cancha no es de esa sede';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM canchas.sedes WHERE id = v_sede) THEN
    RAISE EXCEPTION 'La sede no existe';
  END IF;
  IF p_fin IS NULL OR p_inicio IS NULL OR p_fin <= p_inicio THEN
    RAISE EXCEPTION 'El fin tiene que ser posterior al inicio';
  END IF;
  PERFORM canchas._bloquear_sede(v_sede);
  SELECT array_agg(r.id) INTO v_ids
  FROM canchas.reservas r JOIN canchas.canchas c ON c.id = r.cancha_id
  WHERE c.sede_id = v_sede AND (p_cancha IS NULL OR r.cancha_id = p_cancha)
    AND r.estado = 'confirmada' AND r.fin > now()
    AND tstzrange(r.inicio, r.fin, '[)') && tstzrange(p_inicio, p_fin, '[)');
  v_n := canchas._resolver_conflictos(v_ids, btrim(p_motivo), p_cancelar_conflictos);
  INSERT INTO canchas.bloqueos (sede_id, cancha_id, inicio, fin, tipo, motivo)
  VALUES (v_sede, p_cancha, p_inicio, p_fin, coalesce(p_tipo, 'colegio'), p_motivo)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'canceladas', v_n);
END;
$$;

CREATE FUNCTION canchas.eliminar_bloqueo(p_bloqueo uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM canchas._exigir_gestion();
  DELETE FROM canchas.bloqueos WHERE id = p_bloqueo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El bloqueo no existe';
  END IF;
END;
$$;

CREATE FUNCTION canchas.crear_bloqueo_recurrente(
  p_sede uuid, p_cancha uuid, p_dias smallint[], p_hora_inicio time, p_hora_fin time, p_desde date, p_hasta date,
  p_tipo text, p_motivo text, p_cancelar_conflictos boolean DEFAULT false
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_sede uuid := p_sede;
  v_ids uuid[];
  v_n integer;
  v_id uuid;
BEGIN
  PERFORM canchas._exigir_gestion();
  IF p_cancha IS NOT NULL THEN
    SELECT sede_id INTO v_sede FROM canchas.canchas WHERE id = p_cancha;
    IF v_sede IS NULL OR (p_sede IS NOT NULL AND v_sede <> p_sede) THEN
      RAISE EXCEPTION 'La cancha no es de esa sede';
    END IF;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM canchas.sedes WHERE id = v_sede) THEN
    RAISE EXCEPTION 'La sede no existe';
  END IF;
  IF NOT canchas._dias_validos(p_dias) THEN
    RAISE EXCEPTION 'Elegí al menos un día de la semana';
  END IF;
  IF p_hora_inicio IS NULL OR p_hora_fin IS NULL OR p_hora_fin <= p_hora_inicio THEN
    RAISE EXCEPTION 'El horario no es válido';
  END IF;
  IF p_desde IS NULL OR (p_hasta IS NOT NULL AND p_hasta < p_desde) THEN
    RAISE EXCEPTION 'La vigencia no es válida';
  END IF;
  PERFORM canchas._bloquear_sede(v_sede);
  SELECT array_agg(r.id) INTO v_ids
  FROM canchas.reservas r
  JOIN canchas.canchas c ON c.id = r.cancha_id
  CROSS JOIN LATERAL canchas._ocurrencias(p_dias, p_hora_inicio, p_hora_fin, canchas._local(r.inicio)::date,
                                          canchas._local(r.inicio)::date) o
  WHERE c.sede_id = v_sede AND (p_cancha IS NULL OR r.cancha_id = p_cancha)
    AND r.estado = 'confirmada' AND r.fin > now()
    AND canchas._local(r.inicio)::date >= p_desde
    AND (p_hasta IS NULL OR canchas._local(r.inicio)::date <= p_hasta)
    AND tstzrange(o.inicio, o.fin, '[)') && tstzrange(r.inicio, r.fin, '[)');
  v_n := canchas._resolver_conflictos(v_ids, btrim(p_motivo), p_cancelar_conflictos);
  INSERT INTO canchas.bloqueos_recurrentes (sede_id, cancha_id, dias, hora_inicio, hora_fin, desde, hasta, tipo, motivo)
  VALUES (v_sede, p_cancha, p_dias, p_hora_inicio, p_hora_fin, p_desde, p_hasta, coalesce(p_tipo, 'colegio'), p_motivo)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object('id', v_id, 'canceladas', v_n);
END;
$$;

CREATE FUNCTION canchas.eliminar_bloqueo_recurrente(p_bloqueo uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM canchas._exigir_gestion();
  DELETE FROM canchas.bloqueos_recurrentes WHERE id = p_bloqueo;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'El bloqueo no existe';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Lectura
-- ------------------------------------------------------------
-- Sedes, disciplinas (marcando las propias) y si puede gestionar.
CREATE FUNCTION canchas.contexto() RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_gestion boolean := canchas._es_servidor() OR canchas.puede_gestionar();
BEGIN
  PERFORM canchas._exigir_ver();
  RETURN jsonb_build_object(
    'puede_gestionar', v_gestion,
    'sedes', coalesce((SELECT jsonb_agg(to_jsonb(s) - 'updated_by' - 'created_at' - 'updated_at' ORDER BY s.orden, s.nombre)
                       FROM canchas.sedes s WHERE s.activa OR v_gestion), '[]'),
    'disciplinas', coalesce((SELECT jsonb_agg(jsonb_build_object('id', d.id, 'nombre', d.nombre,
                                                                 'propia', socios._es_representante(d.id))
                                              ORDER BY d.nombre)
                             FROM public.disciplinas d WHERE coalesce(d.activa, true)), '[]')
  );
END;
$$;

-- Canchas, reservas confirmadas y bloqueos de una sede en un rango de días.
CREATE FUNCTION canchas.agenda(p_sede uuid, p_desde date, p_hasta date) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_gestion boolean := canchas._es_servidor() OR canchas.puede_gestionar();
BEGIN
  PERFORM canchas._exigir_ver();
  IF p_desde IS NULL OR p_hasta IS NULL OR p_hasta < p_desde OR p_hasta > p_desde + 62 THEN
    RAISE EXCEPTION 'El rango de fechas no es válido (máximo 62 días)';
  END IF;
  RETURN jsonb_build_object(
    'desde', p_desde,
    'hasta', p_hasta,
    'canchas', coalesce((SELECT jsonb_agg(to_jsonb(c) - 'updated_by' - 'created_at' - 'updated_at' ORDER BY c.orden, c.codigo)
                         FROM canchas.canchas c WHERE c.sede_id = p_sede AND (c.activa OR v_gestion)), '[]'),
    'reservas', coalesce((
      SELECT jsonb_agg(jsonb_build_object(
               'id', r.id, 'cancha_id', r.cancha_id, 'inicio', r.inicio, 'fin', r.fin,
               'disciplina_id', r.disciplina_id, 'disciplina', d.nombre, 'motivo', r.motivo, 'notas', r.notas,
               'serie_id', r.serie_id, 'reservado_por_nombre', r.reservado_por_nombre, 'created_at', r.created_at,
               'puede_cancelar', canchas._puede_reservar(r.disciplina_id) AND (r.fin > now() OR v_gestion))
             ORDER BY r.inicio)
      FROM canchas.reservas r
      JOIN canchas.canchas c ON c.id = r.cancha_id
      LEFT JOIN public.disciplinas d ON d.id = r.disciplina_id
      WHERE c.sede_id = p_sede AND r.estado = 'confirmada'
        AND r.inicio < canchas._instante(p_hasta + 1, '00:00') AND r.fin > canchas._instante(p_desde, '00:00')), '[]'),
    'bloqueos', coalesce((
      SELECT jsonb_agg(to_jsonb(b) ORDER BY b.inicio) FROM canchas._bloqueos_en(p_sede, p_desde, p_hasta) b), '[]')
  );
END;
$$;

-- ------------------------------------------------------------
-- RLS, auditoría, Realtime y permisos
-- ------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['sedes', 'canchas', 'series', 'reservas', 'bloqueos', 'bloqueos_recurrentes'] LOOP
    EXECUTE format('ALTER TABLE canchas.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON canchas.%I FOR SELECT TO authenticated USING (canchas.puede_ver())',
                   t || '_lectura', t);
    EXECUTE format('REVOKE ALL ON canchas.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON canchas.%I TO authenticated, service_role', t);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR UPDATE OR DELETE ON canchas.%I
                    FOR EACH ROW EXECUTE FUNCTION contabilidad._auditar()', t || '_auditoria', t);
  END LOOP;
  -- Realtime: todos ven lo mismo sin recargar.
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE canchas.sedes, canchas.canchas, canchas.reservas,
      canchas.bloqueos, canchas.bloqueos_recurrentes;
  END IF;
END $$;

-- Sedes y canchas: edición directa de secretaría (los triggers validan).
CREATE POLICY sedes_escritura ON canchas.sedes FOR ALL TO authenticated
  USING (canchas.puede_gestionar()) WITH CHECK (canchas.puede_gestionar());
CREATE POLICY canchas_escritura ON canchas.canchas FOR ALL TO authenticated
  USING (canchas.puede_gestionar()) WITH CHECK (canchas.puede_gestionar());
GRANT INSERT, UPDATE, DELETE ON canchas.sedes, canchas.canchas TO authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA canchas TO service_role;

REVOKE EXECUTE ON ALL FUNCTIONS IN SCHEMA canchas FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION canchas.puede_gestionar(), canchas.puede_ver(), canchas._dias_validos(smallint[]),
  canchas._plano_valido(jsonb), canchas.contexto(), canchas.agenda(uuid, date, date),
  canchas.reservar(uuid, timestamptz, timestamptz, integer, text, text), canchas.cancelar_reserva(uuid, text),
  canchas.previsualizar_serie(uuid, smallint[], time, time, date, date),
  canchas.crear_serie(uuid, smallint[], time, time, date, date, integer, text, text, boolean),
  canchas.cancelar_serie(uuid, date, text),
  canchas.crear_bloqueo(uuid, uuid, timestamptz, timestamptz, text, text, boolean), canchas.eliminar_bloqueo(uuid),
  canchas.crear_bloqueo_recurrente(uuid, uuid, smallint[], time, time, date, date, text, text, boolean),
  canchas.eliminar_bloqueo_recurrente(uuid)
  TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA canchas TO service_role;

-- ------------------------------------------------------------
-- Sede 1: Polideportivo Gonzaga
-- ------------------------------------------------------------
WITH s AS (
  INSERT INTO canchas.sedes (nombre, direccion, orden, plano) VALUES (
    'Polideportivo Gonzaga', 'Colegio Seminario', 1,
    '{"viewBox": "0 0 680 360", "elementos": [
       {"tipo": "zona", "x": 20, "y": 30, "w": 150, "h": 50, "texto": "Explanada"},
       {"tipo": "cancha", "codigo": "G4", "x": 20, "y": 88, "w": 150, "h": 190},
       {"tipo": "cancha", "codigo": "G1", "x": 180, "y": 30, "w": 150, "h": 248},
       {"tipo": "cancha", "codigo": "G2", "x": 340, "y": 88, "w": 150, "h": 210},
       {"tipo": "cancha", "codigo": "G3", "x": 500, "y": 20, "w": 160, "h": 278},
       {"tipo": "etiqueta", "texto": "Abajo: gimnasio", "x": 340, "y": 310, "w": 320, "h": 28}
     ]}'::jsonb)
  RETURNING id
)
INSERT INTO canchas.canchas (sede_id, codigo, nombre, superficie, cubierta, deportes, equipamiento, notas, orden)
SELECT s.id, v.codigo, v.nombre, v.superficie, v.cubierta, v.deportes, v.equipamiento, v.notas, v.orden
FROM s, (VALUES
  ('G4', 'Cancha 4 · Sintético', 'pasto_sintetico', false, ARRAY['futbol', 'hockey'], ARRAY['arcos'],
   'Afuera. Cancha chica de fútbol o hockey.', 1),
  ('G1', 'Cancha 1', 'hormigon', true, ARRAY['futbol', 'handball', 'basquet', 'voley'], ARRAY['arcos', 'aros', 'red_voley'],
   NULL, 2),
  ('G2', 'Cancha 2', 'hormigon', true, ARRAY['futbol', 'handball', 'basquet'], ARRAY['arcos', 'aros'], NULL, 3),
  ('G3', 'Cancha 3 · Parquet', 'parquet', true, ARRAY['basquet', 'voley'], ARRAY['aros', 'red_voley'], NULL, 4)
) AS v (codigo, nombre, superficie, cubierta, deportes, equipamiento, notas, orden);
