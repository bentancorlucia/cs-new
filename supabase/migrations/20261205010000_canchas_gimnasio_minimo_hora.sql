-- ============================================================
-- Canchas: reservas de 1 hora como mínimo y gimnasio reservable
--
-- * Una reserva sigue empezando y terminando en pasos de 15 minutos
--   (19:15, 20:30…) pero dura al menos 1 hora.
-- * El gimnasio del Gonzaga (planta baja) pasa a ser una cancha más
--   (código GIM) y se ubica en el plano debajo de G2 y G3. Superficie,
--   deportes y equipamiento se ajustan desde Canchas → Gestión.
-- ============================================================

CREATE OR REPLACE FUNCTION canchas._problema_horario(s canchas.sedes, p_inicio timestamptz, p_fin timestamptz) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_dia date := canchas._local(p_inicio)::date;
  v_desde interval := canchas._local(p_inicio) - v_dia::timestamp;
  v_hasta interval := canchas._local(p_fin) - v_dia::timestamp;
  v_paso integer := 15 * 60;
  v_minimo integer := 60 * 60;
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
  IF extract(epoch FROM v_desde)::integer % v_paso <> 0 OR extract(epoch FROM v_hasta)::integer % v_paso <> 0 THEN
    RETURN 'La reserva tiene que empezar y terminar en horas en punto, y cuarto, y media o menos cuarto';
  END IF;
  IF extract(epoch FROM p_fin - p_inicio)::integer < v_minimo THEN
    RETURN 'La reserva tiene que durar al menos 1 hora';
  END IF;
  RETURN NULL;
END;
$$;

-- ------------------------------------------------------------
-- Gimnasio del Gonzaga
-- ------------------------------------------------------------
INSERT INTO canchas.canchas (sede_id, codigo, nombre, superficie, cubierta, deportes, equipamiento, notas, orden)
SELECT s.id, 'GIM', 'Gimnasio', 'parquet', true, ARRAY['basquet', 'voley', 'handball'], ARRAY['aros', 'red_voley'],
       'Planta baja, debajo de las canchas 2 y 3.', 5
FROM canchas.sedes s
WHERE s.nombre = 'Polideportivo Gonzaga'
ON CONFLICT (sede_id, codigo) DO NOTHING;

-- La etiqueta "Abajo: gimnasio" pasa a ser la cancha GIM; el plano crece hacia abajo.
UPDATE canchas.sedes
SET plano = '{"viewBox": "0 0 680 470", "elementos": [
   {"tipo": "zona", "x": 20, "y": 30, "w": 150, "h": 50, "texto": "Explanada"},
   {"tipo": "cancha", "codigo": "G4", "x": 20, "y": 88, "w": 150, "h": 190},
   {"tipo": "cancha", "codigo": "G1", "x": 180, "y": 30, "w": 150, "h": 248},
   {"tipo": "cancha", "codigo": "G2", "x": 340, "y": 88, "w": 150, "h": 210},
   {"tipo": "cancha", "codigo": "G3", "x": 500, "y": 20, "w": 160, "h": 278},
   {"tipo": "etiqueta", "texto": "Planta baja · gimnasio", "x": 20, "y": 372, "w": 300, "h": 28},
   {"tipo": "cancha", "codigo": "GIM", "x": 340, "y": 316, "w": 320, "h": 144}
 ]}'::jsonb
WHERE nombre = 'Polideportivo Gonzaga'
  AND plano @> '{"elementos": [{"tipo": "etiqueta", "texto": "Abajo: gimnasio"}]}'::jsonb;
