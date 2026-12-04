-- ============================================================
-- Instagram: publicaciones con aprobación, plantillas de imagen y
-- automatización "Nuevo producto".
--
--   * editar_ig_publicacion: se edita solo un borrador (lo aprobado no
--     cambia de contenido, ya lo exige _ig_publicacion_valida);
--   * tope de 30 hashtags por caption (el de Meta);
--   * bucket público `instagram` (solo JPEG: la API de Instagram no acepta
--     otro formato). Lectura pública porque Meta descarga la imagen por
--     URL; escriben secretaría, super_admin y tienda;
--   * automatizaciones propias de Instagram: la tabla
--     comunicaciones.automatizaciones está atada a plantillas de mail.
--     Mismo patrón: nacen apagadas y cada corrida se registra una sola vez
--     (acá, una por producto). Nunca publican: crean un BORRADOR.
-- ============================================================

-- ------------------------------------------------------------
-- Hashtags y edición de borradores
-- ------------------------------------------------------------
-- Cuenta los #hashtags de un texto (mismo criterio que la pantalla).
CREATE FUNCTION comunicaciones._hashtags(p_texto text) RETURNS integer
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT count(*)::integer FROM regexp_matches(coalesce(p_texto, ''), '#[[:alnum:]_]+', 'g')
$$;

ALTER TABLE comunicaciones.ig_publicaciones
  ADD CONSTRAINT ig_publicaciones_hashtags_check CHECK (comunicaciones._hashtags(caption) <= 30);

CREATE FUNCTION comunicaciones.editar_ig_publicacion(
  p_publicacion uuid, p_tipo text, p_caption text, p_imagenes text[], p_alt_text text DEFAULT NULL
) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM comunicaciones._exigir_publicacion_ig();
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
  IF comunicaciones._hashtags(p_caption) > 30 THEN
    RAISE EXCEPTION 'El texto supera los 30 hashtags';
  END IF;

  UPDATE comunicaciones.ig_publicaciones
     SET tipo = p_tipo, caption = coalesce(p_caption, ''), imagenes = p_imagenes,
         alt_text = nullif(btrim(p_alt_text), '')
   WHERE id = p_publicacion AND estado = 'borrador';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Solo se edita una publicación en borrador';
  END IF;
END;
$$;

-- ------------------------------------------------------------
-- Bucket de imágenes (JPEG, hasta 8 MB como pide Meta)
-- ------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('instagram', 'instagram', true, 8388608, ARRAY['image/jpeg'])
ON CONFLICT (id) DO NOTHING;

-- Bucket público: la URL pública (/object/public/instagram/...) se lee sin
-- sesión, que es lo que usa Meta. El listado queda para quien publica.
CREATE POLICY instagram_staff_read_storage ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'instagram' AND comunicaciones.puede_publicar_ig());
CREATE POLICY instagram_staff_insert_storage ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'instagram' AND comunicaciones.puede_publicar_ig());
CREATE POLICY instagram_staff_update_storage ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'instagram' AND comunicaciones.puede_publicar_ig())
  WITH CHECK (bucket_id = 'instagram' AND comunicaciones.puede_publicar_ig());
CREATE POLICY instagram_staff_delete_storage ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'instagram' AND comunicaciones.puede_publicar_ig());

-- ------------------------------------------------------------
-- Automatizaciones de Instagram
-- ------------------------------------------------------------
CREATE TABLE comunicaciones.ig_automatizaciones (
  clave text PRIMARY KEY,
  nombre text NOT NULL,
  descripcion text,
  activa boolean NOT NULL DEFAULT false,
  -- Cuenta donde se crea el borrador.
  cuenta_id uuid REFERENCES comunicaciones.ig_cuentas (id) ON DELETE SET NULL,
  -- Clave de la plantilla de imagen (src/lib/comunicaciones/ig-plantillas).
  plantilla text NOT NULL CHECK (length(btrim(plantilla)) > 0),
  parametros jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (NOT activa OR cuenta_id IS NOT NULL)
);
INSERT INTO comunicaciones.ig_automatizaciones (clave, nombre, descripcion, plantilla) VALUES
('nuevo_producto', 'Nuevo producto en la tienda',
 'Cuando un producto queda publicado en la tienda con stock por primera vez, arma un borrador con la plantilla '
 '«Nuevo producto». No publica nada: el borrador espera aprobación.', 'nuevo_producto');

-- Una fila por disparo; UNIQUE (clave, ref_id): una sola vez por producto.
-- pendiente → hecha (con su borrador) | fallida (tras 5 intentos o sin cuenta).
CREATE TABLE comunicaciones.ig_auto_corridas (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  clave text NOT NULL REFERENCES comunicaciones.ig_automatizaciones (clave),
  ref_id text NOT NULL,
  cuenta_id uuid NOT NULL REFERENCES comunicaciones.ig_cuentas (id) ON DELETE CASCADE,
  estado text NOT NULL DEFAULT 'pendiente' CHECK (estado IN ('pendiente', 'hecha', 'fallida')),
  publicacion_id uuid REFERENCES comunicaciones.ig_publicaciones (id) ON DELETE SET NULL,
  intentos smallint NOT NULL DEFAULT 0 CHECK (intentos >= 0),
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  procesada_at timestamptz,
  UNIQUE (clave, ref_id),
  CHECK (estado <> 'hecha' OR procesada_at IS NOT NULL),
  CHECK (estado <> 'fallida' OR error IS NOT NULL)
);
CREATE INDEX ig_auto_corridas_pendientes_idx ON comunicaciones.ig_auto_corridas (created_at) WHERE estado = 'pendiente';

-- Quien publica configura (activa y cuenta); la clave no cambia y la
-- cuenta tiene que estar conectada para prenderla.
CREATE FUNCTION comunicaciones._ig_automatizacion_valida() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  IF NEW.clave <> OLD.clave THEN
    RAISE EXCEPTION 'Una automatización no cambia de clave';
  END IF;
  IF NEW.activa AND NOT EXISTS (SELECT 1 FROM comunicaciones.ig_cuentas WHERE id = NEW.cuenta_id AND activa) THEN
    RAISE EXCEPTION 'Elegí una cuenta de Instagram conectada para prender la automatización';
  END IF;
  NEW.updated_at := now();
  NEW.updated_by := contabilidad._usuario();
  RETURN NEW;
END;
$$;
CREATE TRIGGER ig_automatizaciones_valida BEFORE UPDATE ON comunicaciones.ig_automatizaciones
  FOR EACH ROW EXECUTE FUNCTION comunicaciones._ig_automatizacion_valida();

-- Disparo: el producto pasa a estar activo (visible en la tienda) y con
-- stock, y antes no lo estaba. El stock de las variantes se suma en
-- productos.stock_actual, así que también entra por acá. Nunca corta la
-- operación del producto (venta, compra, ajuste): si algo falla, avisa y sigue.
CREATE FUNCTION comunicaciones._ig_auto_producto() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_a comunicaciones.ig_automatizaciones;
BEGIN
  IF NOT (coalesce(NEW.activo, false) AND coalesce(NEW.stock_actual, 0) > 0) THEN
    RETURN NULL;
  END IF;
  IF TG_OP = 'UPDATE' AND coalesce(OLD.activo, false) AND coalesce(OLD.stock_actual, 0) > 0 THEN
    RETURN NULL;
  END IF;
  BEGIN
    SELECT * INTO v_a FROM comunicaciones.ig_automatizaciones WHERE clave = 'nuevo_producto';
    IF coalesce(v_a.activa, false) AND v_a.cuenta_id IS NOT NULL THEN
      INSERT INTO comunicaciones.ig_auto_corridas (clave, ref_id, cuenta_id)
      VALUES ('nuevo_producto', NEW.id::text, v_a.cuenta_id)
      ON CONFLICT (clave, ref_id) DO NOTHING;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'Instagram (nuevo producto %): %', NEW.id, SQLERRM;
  END;
  RETURN NULL;
END;
$$;
CREATE TRIGGER productos_ig_nuevo_producto AFTER INSERT OR UPDATE OF activo, stock_actual ON public.productos
  FOR EACH ROW EXECUTE FUNCTION comunicaciones._ig_auto_producto();

-- El cron arma la imagen (next/og + sharp), la sube y llama acá: crea el
-- borrador y cierra la corrida en la misma transacción (sin duplicados si
-- dos corridas toman la misma).
CREATE FUNCTION comunicaciones.completar_ig_auto_corrida(
  p_corrida bigint, p_imagenes text[], p_caption text, p_alt_text text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_c comunicaciones.ig_auto_corridas;
  v_plantilla text;
  v_id uuid;
BEGIN
  PERFORM comunicaciones._exigir_servidor();
  SELECT * INTO v_c FROM comunicaciones.ig_auto_corridas WHERE id = p_corrida FOR UPDATE;
  IF v_c.estado IS DISTINCT FROM 'pendiente' THEN
    RETURN NULL;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM comunicaciones.ig_cuentas WHERE id = v_c.cuenta_id AND activa) THEN
    UPDATE comunicaciones.ig_auto_corridas
       SET estado = 'fallida', error = 'La cuenta de Instagram está desconectada', procesada_at = now()
     WHERE id = p_corrida;
    RETURN NULL;
  END IF;
  SELECT plantilla INTO v_plantilla FROM comunicaciones.ig_automatizaciones WHERE clave = v_c.clave;

  INSERT INTO comunicaciones.ig_publicaciones (cuenta_id, tipo, caption, imagenes, alt_text, origen, ref_tipo, ref_id,
                                               plantilla, creado_por)
  VALUES (v_c.cuenta_id, CASE WHEN cardinality(p_imagenes) > 1 THEN 'carrusel' ELSE 'imagen' END,
          left(coalesce(p_caption, ''), 2200), p_imagenes, nullif(btrim(p_alt_text), ''), 'producto', 'producto',
          v_c.ref_id, v_plantilla, NULL)
  RETURNING id INTO v_id;

  UPDATE comunicaciones.ig_auto_corridas
     SET estado = 'hecha', publicacion_id = v_id, error = NULL, procesada_at = now(), intentos = intentos + 1
   WHERE id = p_corrida;
  RETURN v_id;
END;
$$;

-- Falló armar la pieza: se reintenta en las próximas corridas del cron
-- hasta 5 veces; después queda fallida (no vuelve a dispararse).
CREATE FUNCTION comunicaciones.fallar_ig_auto_corrida(p_corrida bigint, p_error text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  PERFORM comunicaciones._exigir_servidor();
  UPDATE comunicaciones.ig_auto_corridas
     SET intentos = intentos + 1, error = left(coalesce(p_error, 'Error sin detalle'), 1000),
         estado = CASE WHEN intentos + 1 >= 5 THEN 'fallida' ELSE 'pendiente' END,
         procesada_at = CASE WHEN intentos + 1 >= 5 THEN now() END
   WHERE id = p_corrida AND estado = 'pendiente';
END;
$$;

-- ------------------------------------------------------------
-- RLS y permisos
-- ------------------------------------------------------------
DO $$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['ig_automatizaciones', 'ig_auto_corridas'] LOOP
    EXECUTE format('ALTER TABLE comunicaciones.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY %I ON comunicaciones.%I FOR SELECT TO authenticated USING (comunicaciones.puede_ver())',
                   t || '_lectura', t);
    EXECUTE format('REVOKE ALL ON comunicaciones.%I FROM PUBLIC, anon, authenticated', t);
    EXECUTE format('GRANT SELECT ON comunicaciones.%I TO authenticated', t);
    EXECUTE format('GRANT SELECT, INSERT, UPDATE, DELETE ON comunicaciones.%I TO service_role', t);
  END LOOP;
END $$;
CREATE TRIGGER ig_automatizaciones_auditoria AFTER INSERT OR UPDATE OR DELETE ON comunicaciones.ig_automatizaciones
  FOR EACH ROW EXECUTE FUNCTION contabilidad._auditar();

-- Configurar (prender/apagar, cuenta, parámetros): quien publica en Instagram.
CREATE POLICY ig_automatizaciones_escritura ON comunicaciones.ig_automatizaciones FOR UPDATE TO authenticated
  USING (comunicaciones.puede_publicar_ig()) WITH CHECK (comunicaciones.puede_publicar_ig());
GRANT UPDATE (activa, cuenta_id, parametros) ON comunicaciones.ig_automatizaciones TO authenticated;

REVOKE EXECUTE ON FUNCTION comunicaciones._hashtags(text), comunicaciones._ig_automatizacion_valida(),
  comunicaciones._ig_auto_producto(),
  comunicaciones.editar_ig_publicacion(uuid, text, text, text[], text),
  comunicaciones.completar_ig_auto_corrida(bigint, text[], text, text),
  comunicaciones.fallar_ig_auto_corrida(bigint, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION comunicaciones._hashtags(text),
  comunicaciones.editar_ig_publicacion(uuid, text, text, text[], text)
  TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA comunicaciones TO service_role;
