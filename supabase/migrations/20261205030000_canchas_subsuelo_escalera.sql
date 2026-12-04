-- ============================================================
-- Canchas: plano con subsuelo y escaleras
--
-- * Un elemento del plano puede llevar "nivel": 0 (planta, por defecto)
--   o -1 (subsuelo: debajo de la planta, en las mismas x/y).
-- * Nuevo tipo de elemento "escalera": un hueco en el piso de su nivel
--   (con "texto" muestra el cartel "↓ texto").
-- * El gimnasio del Gonzaga va al subsuelo, debajo de G2 y G3, más chico,
--   y se baja por una escalera detrás de G2, sobre la derecha.
-- ============================================================

CREATE OR REPLACE FUNCTION canchas._plano_valido(p jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
  SELECT coalesce(jsonb_typeof(p), '') = 'object'
     AND coalesce(p ->> 'viewBox', '') ~ '^0 0 [1-9][0-9]{1,4} [1-9][0-9]{1,4}$'
     AND coalesce(jsonb_typeof(p -> 'elementos'), '') = 'array'
     AND NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(p -> 'elementos') e
       WHERE coalesce(jsonb_typeof(e), '') <> 'object'
          OR coalesce(e ->> 'tipo', '') NOT IN ('cancha', 'zona', 'etiqueta', 'escalera')
          OR EXISTS (SELECT 1 FROM unnest(ARRAY['x', 'y', 'w', 'h']) k
                     WHERE coalesce(jsonb_typeof(e -> k), '') <> 'number')
          OR CASE WHEN jsonb_typeof(e -> 'w') = 'number' AND jsonb_typeof(e -> 'h') = 'number'
                  THEN (e ->> 'w')::numeric <= 0 OR (e ->> 'h')::numeric <= 0 ELSE true END
          OR (e ->> 'tipo' = 'cancha' AND coalesce(btrim(e ->> 'codigo'), '') = '')
          OR (e ->> 'tipo' = 'etiqueta' AND coalesce(btrim(e ->> 'texto'), '') = '')
          OR (e ? 'nivel' AND (jsonb_typeof(e -> 'nivel') <> 'number' OR (e ->> 'nivel')::numeric NOT IN (-1, 0)))
     )
$$;

UPDATE canchas.sedes
SET plano = '{"viewBox": "0 0 680 320", "elementos": [
   {"tipo": "zona", "x": 20, "y": 30, "w": 150, "h": 50, "texto": "Explanada"},
   {"tipo": "cancha", "codigo": "G4", "x": 20, "y": 88, "w": 150, "h": 190},
   {"tipo": "cancha", "codigo": "G1", "x": 180, "y": 30, "w": 150, "h": 248},
   {"tipo": "cancha", "codigo": "G2", "x": 340, "y": 88, "w": 150, "h": 210},
   {"tipo": "cancha", "codigo": "G3", "x": 500, "y": 20, "w": 160, "h": 278},
   {"tipo": "escalera", "x": 452, "y": 44, "w": 36, "h": 38, "texto": "Gimnasio"},
   {"tipo": "escalera", "x": 452, "y": 44, "w": 36, "h": 38, "nivel": -1},
   {"tipo": "cancha", "codigo": "GIM", "x": 420, "y": 96, "w": 180, "h": 120, "nivel": -1}
 ]}'::jsonb
WHERE nombre = 'Polideportivo Gonzaga'
  AND plano @> '{"elementos": [{"tipo": "cancha", "codigo": "GIM"}]}'::jsonb;
