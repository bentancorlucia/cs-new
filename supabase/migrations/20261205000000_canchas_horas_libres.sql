-- ============================================================
-- Canchas: reservas a cualquier hora en pasos de 15 minutos
--
-- Antes una reserva tenía que coincidir con los turnos de la sede
-- (19:00, 20:00, 21:00). Ahora puede empezar y terminar en cualquier
-- múltiplo de 15 minutos (19:15, 20:30…) dentro del horario de la sede,
-- y dura como mínimo 30 minutos. Los turnos de la sede quedan como la
-- grilla de la vista (selector del plano y línea de tiempo).
--
-- Vale para reservas sueltas y series (las dos pasan por
-- _problema_horario). Los bloqueos no se validan contra el horario.
-- ============================================================

CREATE OR REPLACE FUNCTION canchas._problema_horario(s canchas.sedes, p_inicio timestamptz, p_fin timestamptz) RETURNS text
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
  v_dia date := canchas._local(p_inicio)::date;
  v_desde interval := canchas._local(p_inicio) - v_dia::timestamp;
  v_hasta interval := canchas._local(p_fin) - v_dia::timestamp;
  v_paso integer := 15 * 60;
  v_minimo integer := 30 * 60;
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
    RETURN 'La reserva tiene que durar al menos 30 minutos';
  END IF;
  RETURN NULL;
END;
$$;
