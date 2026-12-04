-- Instagram: cuentas y token, cola de publicaciones con aprobación,
-- permisos por rol, tope de 24 h, reintentos y métricas.
BEGIN;
SELECT plan(67);

-- Lee como postgres (sin RLS).
CREATE FUNCTION pg_temp.v(p_sql text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE r text; BEGIN EXECUTE p_sql INTO r; RETURN r; END $$;
CREATE FUNCTION pg_temp.como(p_usuario text) RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', json_build_object('sub', p_usuario, 'role', 'authenticated')::text, true)
$$;
-- Sin JWT: como el servidor (service_role).
CREATE FUNCTION pg_temp.servidor() RETURNS void LANGUAGE sql AS $$
  SELECT set_config('request.jwt.claims', '', true)
$$;
CREATE FUNCTION pg_temp.cta() RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM comunicaciones.ig_cuentas WHERE ig_user_id = '17841400000000001'
$$;
CREATE FUNCTION pg_temp.pub(p_caption text) RETURNS uuid LANGUAGE sql SECURITY DEFINER AS $$
  SELECT id FROM comunicaciones.ig_publicaciones WHERE caption = p_caption
$$;
CREATE FUNCTION pg_temp.estado(p_caption text) RETURNS text LANGUAGE sql SECURITY DEFINER AS $$
  SELECT estado FROM comunicaciones.ig_publicaciones WHERE caption = p_caption
$$;

-- Usuarios: secretaría, tienda, tesorero, sin rol.
INSERT INTO auth.users (id, instance_id, aud, role, email, raw_user_meta_data) VALUES
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'secre.ig@example.com', '{"nombre": "Sara", "apellido": "Secretaria"}'),
  ('00000000-0000-0000-0000-0000000000a2', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'tienda.ig@example.com', '{"nombre": "Tito", "apellido": "Tienda"}'),
  ('00000000-0000-0000-0000-0000000000a3', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'teso.ig@example.com', '{"nombre": "Tere", "apellido": "Sorera"}'),
  ('00000000-0000-0000-0000-0000000000a4', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
   'nadie.ig@example.com', '{"nombre": "Na", "apellido": "Die"}');
INSERT INTO public.perfil_roles (perfil_id, rol_id)
SELECT u, r.id FROM (VALUES ('00000000-0000-0000-0000-0000000000a1'::uuid, 'secretaria'),
                            ('00000000-0000-0000-0000-0000000000a2'::uuid, 'tienda'),
                            ('00000000-0000-0000-0000-0000000000a3'::uuid, 'tesorero')) x (u, rol)
JOIN public.roles r ON r.nombre = x.rol;

-- ---------- Conectar la cuenta (servidor, tras el OAuth)
SELECT throws_ok($$ SELECT comunicaciones.conectar_ig_cuenta('17841400000000001', 'clubseminario', 'TOKEN-IG-1',
                      '00000000-0000-0000-0000-0000000000a2') $$,
  '42501', NULL, 'la tienda no conecta cuentas (ni a través del servidor)');
SELECT lives_ok($$ SELECT comunicaciones.conectar_ig_cuenta('17841400000000001', 'clubseminario', 'TOKEN-IG-1',
                     '00000000-0000-0000-0000-0000000000a1', 'Club Seminario', NULL,
                     ARRAY['instagram_business_basic', 'instagram_business_content_publish']) $$,
  'secretaría conecta la cuenta');
SELECT is(comunicaciones.conectar_ig_cuenta('17841400000000001', 'clubseminario', 'TOKEN-IG-2',
            '00000000-0000-0000-0000-0000000000a1'), pg_temp.cta(), 'reconectar actualiza la misma cuenta');
SELECT is(pg_temp.v($$SELECT access_token || '/' || (expira_at IS NULL)::text FROM comunicaciones.ig_credenciales
                      WHERE cuenta_id = (SELECT id FROM comunicaciones.ig_cuentas WHERE ig_user_id = '17841400000000001')$$),
          'TOKEN-IG-2/true', 'renueva el token, que no vence');
SELECT is((SELECT ig_limite_24h FROM comunicaciones.config), 25, 'el tope de 24 h arranca en 25');
SELECT ok(has_table_privilege('service_role', 'comunicaciones.ig_credenciales', 'SELECT'), 'service_role lee el token');

-- ---------- Validaciones
SELECT throws_like($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'carrusel', 'x',
                        ARRAY['https://cdn.example.com/a.jpg']) $$, '%de 2 a 10%', 'un carrusel lleva 2 fotos o más');
SELECT throws_like($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'carrusel', 'x',
                        array_fill('https://cdn.example.com/a.jpg'::text, ARRAY[11])) $$, '%de 2 a 10%', 'y 10 como mucho');
SELECT throws_like($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'x',
                        ARRAY['http://cdn.example.com/a.jpg']) $$, '%https%', 'las imágenes son URLs públicas https');
SELECT throws_like($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', repeat('a', 2201),
                        ARRAY['https://cdn.example.com/a.jpg']) $$, '%2200%', 'el texto tiene 2200 caracteres como mucho');
SELECT throws_like($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'x',
                        ARRAY['https://cdn.example.com/a.jpg'], NULL, 'producto') $$, '%referencia%',
                   'una publicación de producto dice cuál');
SELECT throws_ok($$ INSERT INTO comunicaciones.ig_publicaciones (cuenta_id, tipo, imagenes)
                    VALUES (pg_temp.cta(), 'imagen', ARRAY['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg']) $$,
                 '23514', NULL, 'la tabla también lo controla: una imagen es una sola foto');

-- ---------- Como tienda: crea y aprueba, no conecta ni toca el token
SELECT pg_temp.como('00000000-0000-0000-0000-0000000000a2');
SET LOCAL ROLE authenticated;
SELECT lives_ok($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'P1',
                     ARRAY['https://cdn.example.com/p1.jpg'], 'Camiseta bordó') $$, 'la tienda crea una publicación');
SELECT is(pg_temp.estado('P1'), 'borrador', 'nace en borrador');
SELECT lives_ok($$ SELECT comunicaciones.aprobar_ig_publicacion(pg_temp.pub('P1')) $$, 'la tienda la aprueba');
SELECT is(pg_temp.v($$SELECT estado || '/' || aprobado_por FROM comunicaciones.ig_publicaciones WHERE caption = 'P1'$$),
          'aprobada/00000000-0000-0000-0000-0000000000a2', 'queda aprobada con quién la aprobó');
SELECT lives_ok($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'carrusel', 'P2',
                     ARRAY['https://cdn.example.com/a.jpg', 'https://cdn.example.com/b.jpg'], NULL, 'producto', NULL, '15') $$,
  'un carrusel de un producto');
SELECT is(pg_temp.v($$SELECT ref_tipo || ':' || ref_id FROM comunicaciones.ig_publicaciones WHERE caption = 'P2'$$),
          'producto:15', 'con su referencia');
SELECT lives_ok($$ SELECT comunicaciones.cancelar_ig_publicacion(pg_temp.pub('P2')) $$, 'la tienda cancela');
SELECT is((SELECT count(*) FROM comunicaciones.ig_cuentas), 1::bigint, 'la tienda ve la cuenta');
SELECT throws_ok($$ SELECT * FROM comunicaciones.ig_credenciales $$, '42501', NULL, 'la tienda no lee el token');
SELECT throws_ok($$ SELECT comunicaciones.conectar_ig_cuenta('999', 'otra', 'T', '00000000-0000-0000-0000-0000000000a2') $$,
                 '42501', NULL, 'la tienda no conecta cuentas');
SELECT throws_ok($$ SELECT comunicaciones.desconectar_ig_cuenta(pg_temp.cta()) $$, '42501', NULL, 'ni las desconecta');
SELECT throws_ok($$ INSERT INTO comunicaciones.ig_cuentas (ig_user_id, username) VALUES ('999', 'otra') $$,
                 '42501', NULL, 'ni escribe la tabla de cuentas');
SELECT throws_ok($$ UPDATE comunicaciones.ig_publicaciones SET caption = 'otro' $$, '42501', NULL,
                 'la cola se cambia solo con las funciones');
SELECT throws_ok($$ SELECT * FROM comunicaciones.tomar_ig_publicaciones() $$, '42501', NULL, 'no toma de la cola (worker)');
SELECT throws_ok($$ SELECT comunicaciones.resultado_ig_publicacion(pg_temp.pub('P1'), true, '1') $$, '42501', NULL,
                 'ni registra resultados');
SELECT throws_ok($$ UPDATE comunicaciones.config SET ig_limite_24h = 100 $$, '42501', NULL, 'ni sube el tope de 24 h');
SELECT lives_ok($$ UPDATE comunicaciones.config SET whatsapp_mensajes = whatsapp_mensajes $$,
                'pero sigue editando el WhatsApp de la tienda');
RESET ROLE;

-- ---------- Tesorero: ve, no escribe
SELECT pg_temp.como('00000000-0000-0000-0000-0000000000a3');
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*) FROM comunicaciones.ig_publicaciones), 2::bigint, 'el tesorero ve la cola');
SELECT lives_ok($$ SELECT * FROM comunicaciones.ig_metricas_cuenta $$, 'y las métricas');
SELECT throws_ok($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'T',
                      ARRAY['https://cdn.example.com/t.jpg']) $$, '42501', NULL, 'el tesorero no crea');
SELECT throws_ok($$ SELECT comunicaciones.aprobar_ig_publicacion(pg_temp.pub('P1')) $$, '42501', NULL, 'ni aprueba');
SELECT throws_ok($$ SELECT comunicaciones.cancelar_ig_publicacion(pg_temp.pub('P1')) $$, '42501', NULL, 'ni cancela');
SELECT throws_ok($$ SELECT comunicaciones.reintentar_ig_publicacion(pg_temp.pub('P1')) $$, '42501', NULL, 'ni reintenta');
SELECT throws_ok($$ SELECT comunicaciones.desconectar_ig_cuenta(pg_temp.cta()) $$, '42501', NULL, 'ni desconecta');
SELECT throws_ok($$ SELECT * FROM comunicaciones.ig_credenciales $$, '42501', NULL, 'ni lee el token');
RESET ROLE;

-- ---------- Sin rol, anónimo y secretaría: nadie lee el token
SELECT pg_temp.como('00000000-0000-0000-0000-0000000000a4');
SET LOCAL ROLE authenticated;
SELECT is((SELECT count(*) FROM comunicaciones.ig_cuentas), 0::bigint, 'un usuario sin rol no ve las cuentas');
SELECT throws_ok($$ SELECT * FROM comunicaciones.ig_credenciales $$, '42501', NULL, 'ni el token');
RESET ROLE;
SET LOCAL ROLE anon;
SELECT set_config('request.jwt.claims', '{"role":"anon"}', true);
SELECT throws_ok($$ SELECT * FROM comunicaciones.ig_credenciales $$, '42501', NULL, 'un anónimo tampoco');
RESET ROLE;
SELECT pg_temp.como('00000000-0000-0000-0000-0000000000a1');
SET LOCAL ROLE authenticated;
SELECT throws_ok($$ SELECT * FROM comunicaciones.ig_credenciales $$, '42501', NULL, 'ni secretaría: solo service_role');
SELECT lives_ok($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'P3',
                     ARRAY['https://cdn.example.com/p3.jpg']) $$, 'secretaría crea');
RESET ROLE;
SELECT pg_temp.servidor();

-- ---------- Worker
CREATE TEMP TABLE tanda AS SELECT * FROM comunicaciones.tomar_ig_publicaciones();
SELECT is((SELECT caption FROM tanda), 'P1', 'sale la aprobada');
SELECT is((SELECT count(*) FROM comunicaciones.tomar_ig_publicaciones()), 0::bigint, 'lo que está publicando no se toma dos veces');

DO $$ BEGIN PERFORM comunicaciones.resultado_ig_publicacion(pg_temp.pub('P1'), false, NULL, NULL, ARRAY['c1'], 'Error 2 transitorio'); END $$;
SELECT is(pg_temp.v($$SELECT estado || '/' || (proximo_intento > now())::text || '/' || container_ids::text
                      FROM comunicaciones.ig_publicaciones WHERE caption = 'P1'$$),
          'aprobada/true/{c1}', 'un error transitorio vuelve a la cola, con espera y guardando los contenedores');
SELECT is((SELECT count(*) FROM comunicaciones.tomar_ig_publicaciones()), 0::bigint, 'espera antes de reintentar');
UPDATE comunicaciones.ig_publicaciones SET proximo_intento = now() WHERE caption = 'P1';
SELECT is((SELECT count(*) FROM comunicaciones.tomar_ig_publicaciones()), 1::bigint, 'pasada la espera, se reintenta');
DO $$ BEGIN PERFORM comunicaciones.resultado_ig_publicacion(pg_temp.pub('P1'), true, '17900000000000001',
                                                             'https://www.instagram.com/p/abc/'); END $$;
SELECT is(pg_temp.v($$SELECT estado || '/' || intentos || '/' || permalink FROM comunicaciones.ig_publicaciones WHERE caption = 'P1'$$),
          'publicada/2/https://www.instagram.com/p/abc/', 'publicada al segundo intento');
SELECT is((SELECT publicacion_id FROM comunicaciones.ig_media WHERE media_id = '17900000000000001'), pg_temp.pub('P1'),
          'y queda en el espejo de posts');
SELECT throws_like($$ SELECT comunicaciones.cancelar_ig_publicacion(pg_temp.pub('P1')) $$, '%no se puede cancelar%',
                   'una publicada no se cancela');
SELECT throws_like($$ UPDATE comunicaciones.ig_publicaciones SET caption = 'otro' WHERE caption = 'P1' $$,
                   '%no cambia de contenido%', 'ni cambia de contenido');
SELECT throws_like($$ DELETE FROM comunicaciones.ig_publicaciones WHERE caption = 'P1' $$, '%borrador%', 'ni se borra');

-- Tope de 24 h por cuenta
UPDATE comunicaciones.config SET ig_limite_24h = 1;
DO $$ BEGIN PERFORM comunicaciones.aprobar_ig_publicacion(pg_temp.pub('P3')); END $$;
SELECT is((SELECT count(*) FROM comunicaciones.tomar_ig_publicaciones()), 0::bigint,
          'con el tope de 24 h alcanzado, la cuenta no publica más');
UPDATE comunicaciones.config SET ig_limite_24h = 25;
SELECT is((SELECT caption FROM comunicaciones.tomar_ig_publicaciones()), 'P3', 'con cupo, sale');

-- Error permanente y reintento manual
DO $$ BEGIN PERFORM comunicaciones.resultado_ig_publicacion(pg_temp.pub('P3'), false, NULL, NULL, NULL,
                                                             'La imagen no es JPEG', true); END $$;
SELECT is(pg_temp.estado('P3'), 'fallida', 'un error permanente la deja fallida');
SELECT pg_temp.como('00000000-0000-0000-0000-0000000000a2');
SET LOCAL ROLE authenticated;
SELECT lives_ok($$ SELECT comunicaciones.reintentar_ig_publicacion(pg_temp.pub('P3')) $$, 'la tienda la reintenta');
RESET ROLE;
SELECT pg_temp.servidor();
SELECT is(pg_temp.v($$SELECT estado || '/' || intentos FROM comunicaciones.ig_publicaciones WHERE caption = 'P3'$$),
          'aprobada/0', 'vuelve a la cola desde cero');

-- Programada a futuro
DO $$ BEGIN
  PERFORM comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'P4', ARRAY['https://cdn.example.com/p4.jpg']);
  PERFORM comunicaciones.aprobar_ig_publicacion(pg_temp.pub('P4'), now() + interval '1 day');
END $$;
SELECT is((SELECT string_agg(caption, ',') FROM comunicaciones.tomar_ig_publicaciones()), 'P3',
          'lo programado para mañana espera');

-- Una corrida que murió publicando: fallida, no se republica sola
UPDATE comunicaciones.ig_publicaciones SET bloqueado_hasta = now() - interval '1 minute' WHERE caption = 'P3';
SELECT is((SELECT count(*) FROM comunicaciones.tomar_ig_publicaciones()), 0::bigint, 'la colgada no se vuelve a tomar');
SELECT is(pg_temp.v($$SELECT estado || '/' || (error LIKE '%revisá en Instagram%')::text
                      FROM comunicaciones.ig_publicaciones WHERE caption = 'P3'$$),
          'fallida/true', 'queda fallida, avisando que se revise en Instagram');

-- Desconectar (secretaría)
DO $$ BEGIN
  PERFORM comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'P5', ARRAY['https://cdn.example.com/p5.jpg']);
  PERFORM comunicaciones.aprobar_ig_publicacion(pg_temp.pub('P5'));
END $$;
SELECT pg_temp.como('00000000-0000-0000-0000-0000000000a1');
SET LOCAL ROLE authenticated;
SELECT lives_ok($$ SELECT comunicaciones.desconectar_ig_cuenta(pg_temp.cta()) $$, 'secretaría desconecta la cuenta');
RESET ROLE;
SELECT pg_temp.servidor();
SELECT is(pg_temp.v($$SELECT activa::text || '/' || (SELECT count(*) FROM comunicaciones.ig_credenciales)
                      FROM comunicaciones.ig_cuentas WHERE ig_user_id = '17841400000000001'$$),
          'false/0', 'queda inactiva y sin token');
SELECT is((SELECT count(*) FROM comunicaciones.tomar_ig_publicaciones()), 0::bigint, 'una cuenta desconectada no publica');
SELECT throws_like($$ SELECT comunicaciones.crear_ig_publicacion(pg_temp.cta(), 'imagen', 'P6',
                        ARRAY['https://cdn.example.com/p6.jpg']) $$, '%desconectada%', 'ni recibe publicaciones nuevas');

-- Métricas y auditoría
SELECT is((SELECT count(*) FROM information_schema.columns
           WHERE table_schema = 'comunicaciones' AND table_name IN ('ig_metricas_cuenta', 'ig_metricas_media')
             AND data_type = 'bigint' AND (is_nullable = 'NO' OR column_default IS NOT NULL)), 0::bigint,
          'las métricas faltantes quedan NULL (sin default 0)');
SELECT ok(EXISTS (SELECT 1 FROM contabilidad.auditoria WHERE tabla = 'ig_publicaciones'), 'la cola queda auditada');
SELECT ok(NOT EXISTS (SELECT 1 FROM contabilidad.auditoria
                      WHERE coalesce(antes::text, '') || coalesce(despues::text, '') LIKE '%TOKEN-IG-%'),
          'el token no queda en la auditoría');

SELECT * FROM finish();
ROLLBACK;
