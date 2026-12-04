-- ============================================================
-- Demo de Instagram para la BASE LOCAL. NO es una migración y no va a
-- rediseño ni a producción: sirve para ver /comunicaciones/instagram con
-- datos sin conectar una cuenta real.
--
--   psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/seed-instagram-demo.sql
--
-- Crea la cuenta @clubseminario.demo (sin token: "Sincronizar ahora" va a
-- decir que hay que conectarla) con 60 días de métricas de cuenta y 14
-- posts. Algunos datos quedan en NULL a propósito, como cuando Meta no los
-- informa, para ver los "sin dato". También crea 3 publicaciones para ver
-- /comunicaciones/instagram/publicaciones: un borrador, una aprobada que
-- queda en espera (la cuenta demo no tiene instagram_content_publish) y una
-- fallida. Las imágenes son las del sitio público (https, como exige la base).
-- Se puede correr de nuevo: borra y vuelve a crear la demo. Para sacarla:
--
--   BEGIN;
--   ALTER TABLE comunicaciones.ig_publicaciones DISABLE TRIGGER ig_publicaciones_valida;
--   DELETE FROM comunicaciones.ig_publicaciones WHERE cuenta_id = '00000000-0000-4000-8000-000000000a01';
--   ALTER TABLE comunicaciones.ig_publicaciones ENABLE TRIGGER ig_publicaciones_valida;
--   DELETE FROM comunicaciones.ig_cuentas WHERE id = '00000000-0000-4000-8000-000000000a01';
--   COMMIT;
-- ============================================================

BEGIN;

-- Seguro: no corre en una base con cuentas reales conectadas.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM comunicaciones.ig_credenciales) THEN
    RAISE EXCEPTION 'Esta base tiene cuentas de Instagram reales conectadas: el seed de demo es solo para la base local';
  END IF;
END $$;

-- Las publicaciones no aprobadas no se borran (trigger de la cola) y la
-- cuenta no se borra con publicaciones (ON DELETE RESTRICT): para la demo
-- se apaga el trigger solo dentro de esta transacción.
ALTER TABLE comunicaciones.ig_publicaciones DISABLE TRIGGER ig_publicaciones_valida;
DELETE FROM comunicaciones.ig_publicaciones WHERE cuenta_id = '00000000-0000-4000-8000-000000000a01';
ALTER TABLE comunicaciones.ig_publicaciones ENABLE TRIGGER ig_publicaciones_valida;
DELETE FROM comunicaciones.ig_cuentas WHERE id = '00000000-0000-4000-8000-000000000a01';

INSERT INTO comunicaciones.ig_cuentas (id, ig_user_id, username, nombre, foto_url, activa, conectada_at,
                                       ultimo_sync_at, ultimo_error, permisos)
VALUES ('00000000-0000-4000-8000-000000000a01', 'demo-17841400000000000', 'clubseminario.demo', 'Club Seminario (demo)',
        '/images/club/foto-socios.webp', true, now() - interval '60 days',
        date_trunc('day', now() AT TIME ZONE 'America/Montevideo') AT TIME ZONE 'America/Montevideo' + interval '6 hours 31 minutes',
        NULL, ARRAY['instagram_basic', 'instagram_manage_insights']);

-- Métricas de cuenta: ayer y los 59 días anteriores. Los seguidores solo
-- se guardan en algunos días (como el sync, que los anota en "ayer").
WITH hoy AS (SELECT (now() AT TIME ZONE 'America/Montevideo')::date AS d),
dias AS (
  SELECT (hoy.d - n)::date AS fecha, n, 60 - n AS i
  FROM hoy, generate_series(1, 60) AS n
)
INSERT INTO comunicaciones.ig_metricas_cuenta (cuenta_id, fecha, seguidores, reach, views, accounts_engaged,
                                               total_interactions, likes, comments, saves, shares, profile_links_taps)
SELECT '00000000-0000-4000-8000-000000000a01', fecha,
       CASE WHEN n % 3 = 1 OR n <= 8 THEN 4180 + i * 3 + (i % 5) END,
       round(900 + 450 * sin(i / 4.0) + (i * 37 % 300) + CASE WHEN extract(dow FROM fecha) IN (0, 6) THEN 500 ELSE 0 END),
       -- Visualizaciones: sin dato algunos días.
       CASE WHEN n % 11 = 0 THEN NULL ELSE round(2400 + 900 * sin(i / 5.0) + (i * 53 % 700)) END,
       round(120 + 40 * sin(i / 3.0) + (i * 7 % 30)),
       -- El último día, como si Meta todavía no lo hubiera completado.
       CASE WHEN n = 1 THEN NULL ELSE round(160 + 70 * sin(i / 3.0) + (i * 13 % 60)) END,
       round(130 + 50 * sin(i / 3.0)),
       round(12 + (i % 7)),
       CASE WHEN n % 4 = 0 THEN NULL ELSE round(6 + (i % 5)) END,
       round(4 + (i % 6)),
       round(3 + (i % 4))
FROM dias;

-- Posts: uno cada 4 días.
WITH hoy AS (SELECT (now() AT TIME ZONE 'America/Montevideo')::date AS d),
posts AS (
  SELECT k,
         ((hoy.d - (k * 4 + 1)) + time '19:30') AT TIME ZONE 'America/Montevideo' AS publicado_at,
         (ARRAY['IMAGE', 'CAROUSEL_ALBUM', 'VIDEO', 'IMAGE'])[k % 4 + 1] AS media_type,
         CASE WHEN k % 4 = 2 THEN 'REELS' ELSE 'FEED' END AS producto,
         (ARRAY['/images/deportes/Rugby.jpg', '/images/deportes/Hockey.jpg', '/images/deportes/futbol-femenino.jpg',
                '/images/deportes/hb-masculino.jpg', '/images/deportes/Corredores.jpg', '/images/deportes/MamiVolley.jpg',
                '/images/deportes/PapiFutbol.jpg'])[k % 7 + 1] AS imagen,
         (ARRAY['¡Gran fin de semana para el rugby del club! 🏉', 'Arrancan las inscripciones de hockey 2027',
                'Las chicas del fútbol femenino siguen invictas ⚽', 'Handball: resultados de la fecha',
                'Corredores del Seminario en la 10K de Montevideo', 'Mami Volley: nuevo horario los jueves',
                'Papi Fútbol: final del torneo apertura'])[k % 7 + 1] AS caption
  FROM hoy, generate_series(0, 13) AS k
)
INSERT INTO comunicaciones.ig_media (media_id, cuenta_id, media_type, media_product_type, caption, permalink,
                                     media_url, thumbnail_url, publicado_at)
SELECT 'demo-' || k, '00000000-0000-4000-8000-000000000a01', media_type, producto, caption,
       'https://www.instagram.com/clubseminario/', imagen, CASE WHEN media_type = 'VIDEO' THEN imagen END, publicado_at
FROM posts;

-- Fotos diarias de cada post (totales acumulados), desde que se publicó
-- hasta hoy, o hasta sus primeros 30 días (después el sync no las toma).
WITH hoy AS (SELECT (now() AT TIME ZONE 'America/Montevideo')::date AS d),
fotos AS (
  SELECT m.media_id, substr(m.media_id, 6)::int AS k, f::date AS fecha,
         f::date - (m.publicado_at AT TIME ZONE 'America/Montevideo')::date AS edad
  FROM comunicaciones.ig_media m, hoy,
       generate_series((m.publicado_at AT TIME ZONE 'America/Montevideo')::date,
                       least(hoy.d, (m.publicado_at AT TIME ZONE 'America/Montevideo')::date + 30), interval '1 day') AS f
  WHERE m.cuenta_id = '00000000-0000-4000-8000-000000000a01'
)
INSERT INTO comunicaciones.ig_metricas_media (media_id, fecha, views, reach, likes, comments, saves, shares,
                                              total_interactions, profile_visits, follows)
SELECT media_id, fecha,
       round(base * 2.6 * crec), round(base * crec), round(base * 0.09 * crec), round(base * 0.006 * crec),
       -- Algunos posts sin guardados ni compartidos (como cuando Meta no los da).
       CASE WHEN k % 5 = 3 THEN NULL ELSE round(base * 0.012 * crec) END,
       CASE WHEN k % 5 = 3 THEN NULL ELSE round(base * 0.008 * crec) END,
       round(base * 0.116 * crec),
       CASE WHEN k % 4 = 2 THEN NULL ELSE round(base * 0.02 * crec) END,
       CASE WHEN k % 4 = 2 THEN NULL ELSE round(base * 0.004 * crec) END
FROM (
  SELECT media_id, k, fecha, (800 + (k * 379) % 1700 + CASE WHEN k % 4 = 2 THEN 1500 ELSE 0 END)::numeric AS base,
         1 - exp(-(edad + 1) / 2.5) AS crec
  FROM fotos
) x;

-- Publicaciones de demo (la cola): borrador, aprobada en espera y fallida.
INSERT INTO comunicaciones.ig_publicaciones (id, cuenta_id, tipo, caption, imagenes, alt_text, origen, plantilla, estado,
                                             programada_para, aprobado_at, intentos, error, created_at)
VALUES
  ('00000000-0000-4000-8000-000000000b01', '00000000-0000-4000-8000-000000000a01', 'imagen',
   E'¡Arrancan las inscripciones de hockey 2027! 🏑\nEntrenamientos de lunes a jueves en la cancha del club.\n\nMás info en secretaría. #ClubSeminario #Hockey',
   ARRAY['https://www.clubseminario.com.uy/images/deportes/Hockey.jpg'],
   'Jugadoras de hockey del club en la cancha', 'manual', NULL, 'borrador',
   NULL, NULL, 0, NULL, now() - interval '2 hours'),
  ('00000000-0000-4000-8000-000000000b02', '00000000-0000-4000-8000-000000000a01', 'carrusel',
   E'Fin de semana a puro deporte 💪\nRugby y fútbol femenino dejaron todo en la cancha. ¡Gracias por alentar!\n\n#ClubSeminario #Rugby #FútbolFemenino',
   ARRAY['https://www.clubseminario.com.uy/images/deportes/Rugby.jpg',
         'https://www.clubseminario.com.uy/images/deportes/futbol-femenino.jpg'],
   'Plantel de rugby abrazado antes del partido y jugadoras de fútbol femenino', 'manual', NULL, 'aprobada',
   now() - interval '1 hour', now() - interval '3 hours', 0, NULL, now() - interval '1 day'),
  ('00000000-0000-4000-8000-000000000b03', '00000000-0000-4000-8000-000000000a01', 'imagen',
   E'Corredores del Seminario en la 10K de Montevideo 🏃\n#ClubSeminario #Corredores',
   ARRAY['https://www.clubseminario.com.uy/images/deportes/Corredores.jpg'],
   'Grupo de corredores del club en la largada', 'manual', NULL, 'fallida',
   now() - interval '2 days', now() - interval '2 days', 5,
   'Meta no pudo descargar la imagen (demo): revisá que la URL sea pública y JPEG', now() - interval '3 days');

COMMIT;
