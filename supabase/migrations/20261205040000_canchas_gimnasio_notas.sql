-- El gimnasio está en el subsuelo (no en planta baja).
UPDATE canchas.canchas c
SET notas = 'Subsuelo, debajo de G2 y G3. Se baja por la escalera detrás de G2.'
FROM canchas.sedes s
WHERE s.id = c.sede_id AND s.nombre = 'Polideportivo Gonzaga' AND c.codigo = 'GIM' AND c.notas = 'Planta baja.';
