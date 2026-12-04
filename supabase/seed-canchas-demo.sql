-- ============================================================
-- Demo de canchas para la BASE LOCAL. NO es una migración y no va a
-- rediseño ni a producción: sirve para ver /canchas con datos.
--
--   psql postgresql://postgres:postgres@127.0.0.1:<puerto>/postgres -f supabase/seed-canchas-demo.sql
--
-- Necesita la migración de canchas (sede Polideportivo Gonzaga con G1–G4).
-- Usa fechas relativas a hoy: esta semana y la que viene.
--   * Bloqueo recurrente: G3 martes y jueves de 19 a 21, "Alquiler Colegio
--     Seminario", desde el lunes de esta semana y sin fin.
--   * Serie: Básquetbol en G1 lunes y miércoles de 20 a 21, dos semanas.
--   * Reservas sueltas de Hockey, Fútbol, Handball, Mami Volley y una
--     reunión sin disciplina.
-- Todo lo de la demo lleva notas = 'Demo' y se puede correr de nuevo:
-- primero borra la demo anterior.
-- ============================================================

BEGIN;

-- Limpiar la demo anterior (las reservas no se borran por regla: se
-- apaga el trigger solo para esto).
ALTER TABLE canchas.reservas DISABLE TRIGGER reservas_valida;
DELETE FROM canchas.reservas WHERE notas = 'Demo';
ALTER TABLE canchas.reservas ENABLE TRIGGER reservas_valida;
DELETE FROM canchas.series WHERE notas = 'Demo';
DELETE FROM canchas.bloqueos_recurrentes WHERE motivo = 'Alquiler Colegio Seminario (demo)';

DO $$
DECLARE
  v_sede uuid := (SELECT id FROM canchas.sedes WHERE nombre = 'Polideportivo Gonzaga');
  v_lunes date := date_trunc('week', contabilidad._hoy())::date;
  v_serie uuid;
  g1 uuid; g2 uuid; g3 uuid; g4 uuid;
  d_basquet integer := (SELECT id FROM public.disciplinas WHERE slug = 'basquetbol');
  d_hockey integer := (SELECT id FROM public.disciplinas WHERE slug = 'hockey-femenino');
  d_futbol integer := (SELECT id FROM public.disciplinas WHERE slug = 'futbol-masculino');
  d_handball integer := (SELECT id FROM public.disciplinas WHERE slug = 'handball-femenino');
  d_voley integer := (SELECT id FROM public.disciplinas WHERE slug = 'mami-volley');
  r record;
BEGIN
  IF v_sede IS NULL THEN
    RAISE EXCEPTION 'Falta la sede Polideportivo Gonzaga (correr la migración de canchas)';
  END IF;
  SELECT id INTO g1 FROM canchas.canchas WHERE sede_id = v_sede AND codigo = 'G1';
  SELECT id INTO g2 FROM canchas.canchas WHERE sede_id = v_sede AND codigo = 'G2';
  SELECT id INTO g3 FROM canchas.canchas WHERE sede_id = v_sede AND codigo = 'G3';
  SELECT id INTO g4 FROM canchas.canchas WHERE sede_id = v_sede AND codigo = 'G4';

  INSERT INTO canchas.bloqueos_recurrentes (sede_id, cancha_id, dias, hora_inicio, hora_fin, desde, tipo, motivo)
  VALUES (v_sede, g3, '{2,4}', '19:00', '21:00', v_lunes, 'colegio', 'Alquiler Colegio Seminario (demo)');

  -- Serie de entrenamientos (se carga directo para incluir días ya pasados
  -- de esta semana; el trigger valida cada reserva igual).
  INSERT INTO canchas.series (cancha_id, disciplina_id, dias, hora_inicio, hora_fin, desde, hasta, notas, creada_por_nombre)
  VALUES (g1, d_basquet, '{1,3}', '20:00', '21:00', v_lunes, v_lunes + 13, 'Demo', 'Demo')
  RETURNING id INTO v_serie;
  FOR r IN SELECT * FROM canchas._ocurrencias('{1,3}', '20:00', '21:00', v_lunes, v_lunes + 13) LOOP
    INSERT INTO canchas.reservas (cancha_id, inicio, fin, disciplina_id, serie_id, notas, reservado_por_nombre)
    VALUES (g1, r.inicio, r.fin, d_basquet, v_serie, 'Demo', 'Demo');
  END LOOP;

  INSERT INTO canchas.reservas (cancha_id, inicio, fin, disciplina_id, motivo, notas, reservado_por_nombre)
  SELECT v.cancha, canchas._instante(v_lunes + v.dia, v.desde), canchas._instante(v_lunes + v.dia, v.hasta),
         v.disciplina, v.motivo, 'Demo', 'Demo'
  FROM (VALUES
    (g4, 1, time '19:00', time '21:00', d_hockey, NULL::text),
    (g4, 2, time '19:00', time '20:00', d_futbol, NULL),
    (g2, 0, time '19:00', time '20:00', NULL, 'Reunión de entrenadores'),
    (g2, 3, time '20:00', time '21:00', d_handball, NULL),
    (g3, 4, time '21:00', time '22:00', d_voley, NULL),
    (g4, 7, time '19:00', time '21:00', d_hockey, NULL),
    (g2, 9, time '19:00', time '21:00', d_handball, NULL),
    (g3, 11, time '21:00', time '22:00', d_voley, NULL)
  ) AS v (cancha, dia, desde, hasta, disciplina, motivo)
  WHERE v.disciplina IS NOT NULL OR v.motivo IS NOT NULL;
END $$;

COMMIT;
