# Canchas — reservas por sede

Módulo del panel para reservar canchas del club. Rama `rediseno`, schema `canchas`.

## Alcance

- Solo reserva gente del club que entra al panel. No hay socios ni externos, ni cobro.
- Sede 1: **Polideportivo Gonzaga** (es del Colegio Seminario; el club lo usa).
  Sede 2: **Cupra**, se suma después **sin tocar código**: se carga la sede, su plano
  (JSON) y sus canchas desde *Canchas → Gestión*.
- Las canchas no se dividen: una reserva ocupa la cancha entera.
- El Colegio Seminario alquila horarios fijos: en esos horarios la cancha está bloqueada.
- Los espacios reservables son de dos tipos (`canchas.tipo`): **cancha** o **gimnasio**. El
  gimnasio del Gonzaga (código `GIM`) **no es una cancha**: se reserva igual (turnos, bloqueos,
  mínimo de 1 hora) pero no tiene deportes ni arcos/aros/red; piso de goma. Está en el
  **subsuelo**, debajo de G2 y G3, y se baja por una escalera detrás de G2, sobre la derecha.
- El plano admite `"nivel": -1` (subsuelo: debajo de la planta, mismas x/y) y elementos
  `"tipo": "escalera"` (hueco con escalones; con `texto` muestra el cartel "↓ texto"). En 3D el
  subsuelo se dibuja más abajo ("explotado", con guías verticales) para que se vea entero; en
  2D va debajo del plano. El gimnasio se dibuja como sala: paredes al fondo con puerta donde
  llega la escalera, racks con barra, bancos, cintas, mancuernero y colchonetas.
  Migraciones `20261205020000_canchas_tipo_gimnasio` y `20261205030000_canchas_subsuelo_escalera`.
- Las canchas más anchas que largas dibujan arcos y aros en los costados.

## Horario

Todo se configura por sede:

| Campo | Gonzaga | Notas |
|---|---|---|
| `hora_apertura` | 19:00 | |
| `hora_cierre` | 22:00 | puede ser `24:00` |
| `duracion_turno_min` | 60 | el horario tiene que ser múltiplo exacto del turno; solo ordena la vista |
| `dias_habiles` | `{1,2,3,4,5}` | ISO: 1 = lunes … 7 = domingo |

Turnos del Gonzaga: 19:00, 20:00 y 21:00. Los turnos son la grilla de la vista (selector del
plano, columnas de la línea de tiempo); las reservas pueden empezar y terminar a cualquier hora
en pasos de **15 minutos** (19:15–20:30, 20:30–21:30…) dentro del horario, y duran **al menos
1 hora** (migraciones `20261205000000_canchas_horas_libres` y
`20261205010000_canchas_gimnasio_minimo_hora`). Si un turno queda ocupado en
parte, el plano lo dice ("Libre hasta 20:30", "Libre desde 21:30", "Libre a ratos") y la ficha
ofrece reservar el rato libre.

Los días fuera de `dias_habiles` se muestran **Cerrado** y no se pueden reservar.
Toda la hora es la de Montevideo (`America/Montevideo`, UTC−3 fijo; ver `src/lib/timezone.ts`).
En la base las fechas son `timestamptz`; la conversión a día y hora local la hace la base
con `AT TIME ZONE 'America/Montevideo'`.

## Canchas del Gonzaga

De izquierda a derecha en el plano:

| Código | Superficie | Cubierta | Equipamiento | Deportes |
|---|---|---|---|---|
| G4 | pasto sintético | no (afuera) | arcos | fútbol, hockey (cancha chica) |
| G1 | hormigón | sí | arcos, aros, red de vóley | fútbol, handball, básquet, vóley |
| G2 | hormigón | sí | arcos, aros | fútbol, handball, básquet |
| G3 | parquet | sí | aros, red de vóley | básquet, vóley |

Arriba de G4 hay una explanada pequeña: se dibuja (rayada) pero no se reserva.

## Modelo (schema `canchas`)

```
sedes ──< canchas ──< reservas >── series
  │          │
  └──< bloqueos (cancha_id NULL = toda la sede)
  └──< bloqueos_recurrentes (semanales, con vigencia)
```

- **sedes**: nombre, dirección, horario, `duracion_turno_min`, `dias_habiles smallint[]`,
  `plano jsonb`, orden, activa.
- **canchas**: `sede_id`, `codigo` (G1…; mayúsculas, único por sede), nombre,
  `superficie` (`pasto_sintetico | hormigon | parquet | otro`), `cubierta`,
  `deportes text[]` (`futbol, hockey, basquet, voley, handball`), `equipamiento text[]`
  (`arcos, aros, red_voley` u otro texto libre), notas, orden, activa.
- **reservas**: `cancha_id`, `inicio`/`fin` (`timestamptz`), `disciplina_id` y/o `motivo`
  (al menos uno), `reservado_por` (+ nombre), `estado` (`confirmada | cancelada`),
  `serie_id`, notas y datos de la cancelación. No se borran ni se mueven: se cancelan
  y se crea otra.
- **series** (reservas recurrentes, típicas de entrenamientos): cancha, disciplina o motivo,
  `dias`, `hora_inicio`/`hora_fin`, `desde`/`hasta` (temporada, hasta 400 días),
  `estado` (`activa | cancelada`). Al crearla se generan las reservas. Cancelar una fecha
  suelta cancela esa reserva y la serie sigue. Cancelar la serie "desde una fecha"
  cancela las reservas futuras desde ese día y acorta la serie.
- **bloqueos**: puntuales, por cancha o de toda la sede, con `tipo`
  (`colegio | mantenimiento | evento | otro`) y motivo (ej. "Alquiler Colegio Seminario").
- **bloqueos_recurrentes**: semanales (días + hora), con vigencia `desde`/`hasta`
  (`hasta` NULL = sin fin), por cancha o de toda la sede.

### Plano (`sedes.plano`)

El plano es dato, no código. Unidades libres de un `viewBox` (el del Gonzaga es 680×360):

```json
{
  "viewBox": "0 0 680 320",
  "elementos": [
    { "tipo": "zona", "x": 20, "y": 30, "w": 150, "h": 50, "texto": "Explanada" },
    { "tipo": "cancha", "codigo": "G4", "x": 20, "y": 88, "w": 150, "h": 190 },
    { "tipo": "cancha", "codigo": "G1", "x": 180, "y": 30, "w": 150, "h": 248 },
    { "tipo": "cancha", "codigo": "G2", "x": 340, "y": 88, "w": 150, "h": 210 },
    { "tipo": "cancha", "codigo": "G3", "x": 500, "y": 20, "w": 160, "h": 278 },
    { "tipo": "escalera", "x": 452, "y": 44, "w": 36, "h": 38, "texto": "Gimnasio" },
    { "tipo": "escalera", "x": 452, "y": 44, "w": 36, "h": 38, "nivel": -1 },
    { "tipo": "cancha", "codigo": "GIM", "x": 420, "y": 96, "w": 180, "h": 120, "nivel": -1 }
  ]
}
```

- `cancha`: se une a `canchas.codigo` de la misma sede. Una cancha sin elemento en el plano
  igual aparece en la línea de tiempo y en la semana ("sin ubicar en el plano").
- `zona`: rayada, no se toca (explanadas, tribunas, accesos).
- `etiqueta`: texto sobre el piso.

La base valida la forma (CHECK `canchas._plano_valido`). Cupra se carga igual, con sus
coordenadas, desde *Gestión → Sede* (editor JSON con vista previa).

## Reglas que garantiza la base

1. **Sin superposición**: `EXCLUDE USING gist (cancha_id WITH =, tstzrange(inicio, fin) WITH &&)
   WHERE (estado = 'confirmada')` (extensión `btree_gist`). Dos reservas confirmadas de la misma
   cancha no se pisan, aunque lleguen a la vez.
2. **Horario y días**: un trigger `BEFORE INSERT` en `reservas` rechaza lo que cae fuera de
   `dias_habiles`, fuera de apertura–cierre, fuera de los pasos de 15 minutos o de menos de 30, en una cancha o sede
   inactiva, o sobre un bloqueo (puntual o recurrente, de la cancha o de toda la sede).
3. **Bloqueos vs. reservas**: crear un bloqueo sobre reservas confirmadas futuras falla con la
   lista de conflictos, salvo que se pida explícitamente cancelarlas (quedan canceladas con el
   motivo del bloqueo). Reservas y bloqueos de una sede se serializan con un
   `pg_advisory_xact_lock` por sede, así que no hay carrera entre "reservo" y "bloqueo".
4. **Cambios de sede o cancha**: achicar el horario, sacar días, cambiar el turno o desactivar
   una sede/cancha con reservas futuras que dejarían de ser válidas, falla con la cantidad
   afectada. Primero se cancelan esas reservas.
5. **Historial**: las reservas no se borran ni cambian de cancha u horario; solo se cancelan.
   Todo pasa por `contabilidad._auditar()` (sedes, canchas, reservas, series y bloqueos).
6. Las reservas nuevas tienen que terminar en el futuro (no se reserva un turno que ya pasó).

## Permisos

| Quién | Ve | Reserva / cancela | Gestiona sedes, canchas, bloqueos |
|---|---|---|---|
| `super_admin`, `secretaria` | todo | cualquier reserva, con o sin disciplina | sí |
| `representante_disciplina` | todo | solo para **su** disciplina (y cancela solo las de ella) | no |
| `tesorero`, `tienda`, `comision_fiscal`, `eventos`, `scanner` | todo | no | no |

- Lectura: RLS `canchas.puede_ver()` en todas las tablas.
- Escritura de reservas, series y bloqueos: **solo por RPC** (`SECURITY DEFINER`, controlan el
  rol con `socios._exigir` / `socios._es_representante`). No hay `INSERT/UPDATE` directo.
- Sedes y canchas: edición directa con RLS `canchas.puede_gestionar()` (como las plantillas
  de comunicaciones); los triggers validan.
- Proxy: `/canchas` para todos los roles del panel; `/canchas/gestion` solo
  `super_admin` y `secretaria`. Las Server Actions vuelven a controlar y la base de nuevo.

## RPCs

| Función | Quién | Qué hace |
|---|---|---|
| `contexto()` | ver | sedes, disciplinas (con `propia`), `puede_gestionar` |
| `agenda(sede, desde, hasta)` | ver | canchas, reservas (con `puede_cancelar`) y bloqueos expandidos del rango (≤ 62 días) |
| `reservar(cancha, inicio, fin, disciplina, motivo, notas)` | reserva | una reserva; si choca, dice con quién |
| `cancelar_reserva(reserva, motivo)` | reserva | cancela una fecha (también de una serie) |
| `previsualizar_serie(cancha, dias, hora_inicio, hora_fin, desde, hasta)` | ver | cada fecha: `libre / ocupada / bloqueada / cerrada / pasada` |
| `crear_serie(…, omitir_conflictos)` | reserva | crea la serie y sus reservas; con conflictos falla salvo `omitir_conflictos` |
| `cancelar_serie(serie, desde, motivo)` | reserva | cancela las reservas futuras desde una fecha |
| `crear_bloqueo(sede, cancha, inicio, fin, tipo, motivo, cancelar_conflictos)` | gestión | bloqueo puntual |
| `eliminar_bloqueo(id)` | gestión | |
| `crear_bloqueo_recurrente(sede, cancha, dias, hora_inicio, hora_fin, desde, hasta, tipo, motivo, cancelar_conflictos)` | gestión | bloqueo semanal |
| `eliminar_bloqueo_recurrente(id)` | gestión | |

## Pantalla `/canchas`

Menú del panel: sección **Canchas** → *Reservas* (todos) y *Gestión* (secretaría).

- **Sede y día**: selector de sede, día (hoy por defecto) con flechas anterior/siguiente y
  "Hoy". Vista **Día** o **Semana**.
- **Turnos**: pastillas arriba del plano (19:00, 20:00, 21:00 según la sede). Por defecto el
  turno en curso o el próximo. Al cambiar de turno los estados cambian con animación.
- **Plano**:
  - Vista isométrica 3D con CSS (`perspective` + `rotateX(56deg) rotateZ(-38deg)`,
    `transform-style: preserve-3d`), sin librerías 3D. Botón para pasar a plano 2D.
  - Cada cancha es una losa con el color de su superficie (pasto verde, hormigón gris,
    parquet madera) y caras laterales más oscuras para el grosor. La explanada va rayada y
    no se toca.
  - Encima de cada cancha: su código y una pastilla de estado del turno: **Libre** (verde),
    **Reservada** (bordó, con la disciplina), **Colegio** (gris; o Mantenimiento/Evento/
    Bloqueada según el tipo de bloqueo), **Cerrado**.
  - Hover/dedo: la losa sube (`translateZ`). Tocarla la selecciona: más elevada, contorno
    bordó y abre la ficha (superficie, cubierta/afuera, deportes, equipamiento, estado y
    "Reservar este turno" si está libre y se puede).
  - Cada cancha es un `<button>` con `aria-label` ("G1, hormigón, libre a las 20:00") y
    `aria-pressed`; se recorre con Tab y flechas.
  - `prefers-reduced-motion`: plano 2D directo, sin inclinación ni animaciones.
  - Entra en 380 px sin scroll horizontal (el plano escala con el ancho).
- **Línea de tiempo del día**: una fila por cancha de apertura a cierre, bloques de reservas
  y bloqueos a su hora exacta (ancho proporcional a los minutos); lo libre se parte en los
  turnos; tocar un hueco libre abre "Reservar"; tocar una reserva muestra el detalle y,
  si se puede, "Cancelar" (esta fecha o la serie desde esta fecha).
- **Semana**: grilla cancha × día (lunes a domingo) con segmentos proporcionales a la hora; tocar una
  celda abre ese día con esa cancha elegida.
- **Reservar**: cancha, día, desde/hasta (cada 15 minutos, con la duración al lado), disciplina (el representante solo ve las
  suyas; secretaría puede dejar "sin disciplina" con motivo), motivo, notas y "Repetir cada
  semana" (días, hasta fecha) con vista previa de fechas y conflictos.
- **Realtime**: la pantalla escucha `postgres_changes` del schema `canchas` (reservas,
  bloqueos, canchas, sedes) y refresca, así todos ven lo mismo sin recargar.

## Gestión `/canchas/gestion` (secretaría)

- **Sede**: datos, horario, turno y días hábiles; plano (JSON) con vista previa; nueva sede.
- **Canchas**: alta, edición, activar/desactivar, borrar (solo sin reservas).
- **Bloqueos**: puntuales (fecha y hora o día completo) y recurrentes semanales del Colegio
  con vigencia; si hay reservas en conflicto se listan y se puede confirmar cancelarlas.

## Despliegue

1. Migración `supabase/migrations/2026120423xxxx_canchas.sql` (crea el schema, `btree_gist`,
   la sede Gonzaga con su plano y sus 4 canchas, Realtime).
2. Exponer el schema `canchas` en la API (Settings → API → Exposed schemas del branch; en local
   `supabase/config.toml` ya lo lista; después de un `db reset` local:
   `ALTER ROLE authenticator SET pgrst.db_schemas = '…, canchas'; NOTIFY pgrst, 'reload config';`).
3. Regenerar `src/types/canchas.ts` (`generate_typescript_types` del branch, schema `canchas`).
4. Datos de prueba, solo base local: `supabase/seed-canchas-demo.sql`.

## Pendiente / fuera de alcance

- Feriados: por ahora se cargan como bloqueo puntual de toda la sede.
- Avisos por mail de reservas canceladas por un bloqueo.
