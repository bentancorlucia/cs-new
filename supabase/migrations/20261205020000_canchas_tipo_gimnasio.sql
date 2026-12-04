-- ============================================================
-- Canchas: el gimnasio no es una cancha
--
-- Los espacios reservables de una sede pueden ser canchas o gimnasios.
-- Se reservan igual (mismos turnos, bloqueos y reglas), pero un gimnasio
-- no tiene deportes ni equipamiento de cancha (arcos, aros, red) y en el
-- plano se dibuja como una sala, sin líneas de juego.
-- ============================================================

ALTER TABLE canchas.canchas
  ADD COLUMN tipo text NOT NULL DEFAULT 'cancha' CHECK (tipo IN ('cancha', 'gimnasio'));

COMMENT ON COLUMN canchas.canchas.tipo IS
  'cancha: se juega (deportes, equipamiento). gimnasio: sala; se reserva igual pero no es una cancha.';

-- Piso de goma (el del gimnasio).
ALTER TABLE canchas.canchas DROP CONSTRAINT canchas_superficie_check;
ALTER TABLE canchas.canchas ADD CONSTRAINT canchas_superficie_check
  CHECK (superficie IN ('pasto_sintetico', 'hormigon', 'parquet', 'goma', 'otro'));

UPDATE canchas.canchas c
SET tipo = 'gimnasio', superficie = 'goma', deportes = '{}', equipamiento = '{}', notas = 'Planta baja.'
FROM canchas.sedes s
WHERE s.id = c.sede_id AND s.nombre = 'Polideportivo Gonzaga' AND c.codigo = 'GIM';
