# Comunicaciones

Schema `comunicaciones` (migración `20261006100000_comunicaciones.sql`, tests en `supabase/tests/comunicaciones.test.sql`). Modelo tomado de ContaSystem, pero enviando desde el servidor por el SMTP del dominio (cPanel) en lugar de la PC del operador.

## Cómo funciona

1. **Encolar.** Un envío (`envios`) tiene una fila por destinatario en `mensajes`, creada antes de mandar nada. Esa fila es a la vez la cola, el historial y el ancla de la baja. Al encolar se **omiten**, con su motivo, las direcciones inválidas, las repetidas, las dadas de baja y las que ya recibieron ese mismo aviso (`dedupe_key`).
2. **Aprobar.** Los envíos manuales y los de automatizaciones asistidas (por ejemplo, cuotas vencidas) nacen en **borrador** y salen cuando alguien los aprueba (ahora o programados). Los transaccionales (pedidos, entradas) salen solos.
3. **Enviar.** El worker `/api/comunicaciones/worker` corre cada minuto (Vercel Cron) y además se dispara al encolar un mail transaccional. Funciona así:
   - toma tandas con `FOR UPDATE SKIP LOCKED` y respeta el **tope por hora** configurado (cPanel suele limitar);
   - vuelve a chequear la baja;
   - arma el mail (molde del club, texto con formato simple y variables escapadas) y lo manda por SMTP;
   - si el error es transitorio, reintenta con espera de 1, 5, 15, 60 y 240 minutos;
   - si el error es permanente (5xx) o se agotaron los intentos, lo marca como fallido.
4. **Bajas.**
   - **Difusión** admite baja; **institucional** (cuotas, pedidos, entradas) no.
   - La baja es por dirección. Un rebote o un pedido expreso se carga como alcance `total`.
   - El pie de cada mail de difusión trae un enlace firmado (`/baja/<id>.<firma>`): el GET muestra la confirmación y el POST registra la baja. El header `List-Unsubscribe` permite la baja en un clic (RFC 8058), que Gmail y Yahoo exigen para envíos masivos.
   - Las bajas no se borran: se revocan.
5. **Automatizaciones** (`/api/comunicaciones/automatizaciones`, a diario a las 8:00):
   - bienvenida a altas recientes: una vez por persona;
   - cumpleaños: una vez por año;
   - cuotas vencidas: el día del mes configurado, asistida.

   Nacen **apagadas** y cada corrida se registra una sola vez por período.

Los mails de tienda y entradas (`src/lib/email/send.ts`) se encolan con su HTML; el PDF de las entradas se genera al enviar. Ya no se usa Resend.

## Variables de entorno (cargarlas directamente en Vercel, nunca en el chat ni en el repo)

| Variable | Qué es |
|---|---|
| `SMTP_HOST` | servidor SMTP del cPanel (p. ej. `mail.clubseminario.com.uy`) |
| `SMTP_PORT` | `465` (TLS) o `587` (STARTTLS) |
| `SMTP_SECURE` | `false` si se usa 587 |
| `SMTP_USER` | casilla que envía (p. ej. `noreply@clubseminario.com.uy`) |
| `SMTP_PASS` | contraseña de esa casilla |
| `COMUNICACIONES_SECRET` | secreto para firmar los enlaces de baja (si falta, usa `CRON_SECRET`) |
| `NEXT_PUBLIC_SITE_URL` | URL del sitio para los enlaces (por defecto `https://www.clubseminario.com.uy`) |

El remitente que se configure en la pantalla tiene que ser la casilla de `SMTP_USER` (o un alias autorizado por el servidor). En el DNS conviene tener SPF, DKIM (cPanel lo genera en "Email Deliverability") y un registro DMARC empezando por `p=none`.

## Permisos

| Rol | Puede |
|---|---|
| secretaria, super_admin | crear, aprobar y cancelar envíos; plantillas, bajas, automatizaciones, configuración |
| tienda | ver; editar el WhatsApp de la tienda |
| tesorero | ver |

## WhatsApp

El número de la tienda y sus mensajes predefinidos (`pedido_listo`, `consulta`) se guardan en `comunicaciones.config`. La tienda pública los lee con `public.whatsapp_tienda()`. Los botones arman enlaces `wa.me`: no se usa la API paga de WhatsApp Business.

## Instagram

Schema `comunicaciones` (migración `20261204043251_instagram.sql`, tests en `supabase/tests/instagram.test.sql`). Pantalla: `/comunicaciones/instagram`.

### Login: Instagram API with Facebook Login for Business

Meta ya no ofrece "Instagram Login" a apps nuevas. Usamos **Facebook Login for Business** con una **configuración** (`config_id`) creada en la app de Meta. La configuración define los permisos (por eso la URL de login no lleva `scope`) y el tipo de token: un **token de usuario de sistema de negocio**, que **no vence** (no hay renovación).

1. **Conectar** (`GET /api/instagram/conectar`, solo secretaría y super_admin). Arma la URL del diálogo `https://www.facebook.com/dialog/oauth` con `client_id`, `config_id`, `redirect_uri`, `response_type=code`, `override_default_response_type=true`, `prompt=login` y un `state` firmado (`perfil.vence.nonce.firma`, con la firma HMAC de `lib/comunicaciones/baja.ts`). El nonce va además en una cookie httpOnly de 15 minutos.
2. **Callback** (`GET /api/instagram/callback`):
   - valida el `state`: firma, vencimiento, mismo perfil logueado y mismo nonce que la cookie;
   - cambia el `code` por el token en `GET graph.facebook.com/v27.0/oauth/access_token` (`client_id`, `client_secret`, `redirect_uri`, `code`);
   - valida el token con `/debug_token` (válido y de nuestra app) y guarda sus permisos (`scopes`);
   - lista las cuentas con `GET /me/assigned_instagram_accounts`;
   - trae `username`, `name` y `profile_picture_url` de cada cuenta;
   - guarda cada cuenta con `conectar_ig_cuenta` (service_role). Si la cuenta ya existía, la actualiza y la vuelve a activar.
   - El token queda en `ig_credenciales`, que solo lee service_role.
   - Al final vuelve a la pantalla con un aviso (toast).
3. **Desconectar** (server action, gestión): deja la cuenta inactiva y borra el token. El historial y las métricas quedan. Para quitarle el acceso del todo a la app, hay que sacarla también en las integraciones de negocio de Facebook.

El cliente (`src/lib/comunicaciones/instagram.ts`) no conoce las tablas del club: recibe token e IDs por parámetro. Funciona así:
- usa `graph.facebook.com` con la versión `v27.0`;
- manda el token solo en el header `Authorization`. La excepción es `input_token` de `/debug_token`, que Meta exige en la URL;
- traduce al español los errores de Meta.

### Permisos de la configuración

La configuración actual da `instagram_basic` e `instagram_manage_insights`: sirve para leer cuentas, posts y métricas. **Publicar** necesita una configuración con `instagram_content_publish`. Con esa configuración hay que volver a conectar la cuenta para que el token nuevo tenga el permiso. En la pantalla, cada cuenta muestra si puede publicar.

### Cron `/api/cron/instagram` (cada 10 minutos, `CRON_SECRET`)

- **Publicación.** Solo si `INSTAGRAM_PUBLICACION_HABILITADA=true` **y** el token de la cuenta tiene `instagram_content_publish`. Si falta alguna de las dos, no se llama a Meta y lo aprobado queda en espera. Por cada publicación:
  - crea los contenedores (`POST /<IG_ID>/media` con `image_url` JPEG público, `caption`, `alt_text`; en un carrusel, primero los ítems con `is_carousel_item` y después `media_type=CAROUSEL` con `children`);
  - espera a que el contenedor esté `FINISHED` (`GET /<container>?fields=status_code`), sin pasar de unos 50 s por corrida. Lo que siga `IN_PROGRESS` vuelve a la cola con sus contenedores y se retoma en la corrida siguiente;
  - publica con `POST /<IG_ID>/media_publish` (`creation_id`) y guarda el permalink.

  Los errores transitorios reintentan con espera de 1, 5, 15, 60 y 240 minutos, como los mails. Los permanentes, o 5 intentos agotados, marcan la publicación como fallida. Un contenedor vencido (24 h) o con error se vuelve a crear. Meta permite 50 publicaciones por API cada 24 h (`content_publishing_limit`); nuestro tope (`config.ig_limite_24h`) es más bajo.
- **Sincronización diaria** desde las 06:30 de Montevideo. Corre para cada cuenta activa cuyo último sync es anterior a las 06:30 de hoy; si una corrida no llega, la siguiente sigue con las que faltan. Hace esto:
  - actualiza `username`, nombre y foto (la URL de Meta vence);
  - guarda en `ig_media` los últimos 50 posts (sin historias);
  - para los posts de los últimos 30 días guarda en `ig_metricas_media` una foto con fecha de hoy. Cada post tiene sus totales acumulados: feed `views, reach, likes, comments, saved, shares, total_interactions, profile_visits, follows`; reels lo mismo sin `profile_visits` ni `follows`;
  - guarda en `ig_metricas_cuenta` las métricas de **ayer** y de los dos días anteriores, porque Meta tarda hasta 48 h en completarlas. Se piden con `period=day`, `metric_type=total_value`: `reach, views, accounts_engaged, total_interactions, likes, comments, saves, shares, profile_links_taps`. `impressions` está deprecada y no se usa;
  - toma `seguidores` de `followers_count` del perfil al momento del sync y lo guarda en la fila de ayer. `follower_count` ya no figura en las métricas vigentes;
  - lo que Meta no informa queda en NULL, nunca en 0;
  - si algo falla, el error queda en `ig_cuentas.ultimo_error` y se reintenta en el turno del día siguiente.

### Variables de entorno (en Vercel, nunca en el repo)

| Variable | Qué es |
|---|---|
| `META_APP_ID` | ID de la app de Meta (`client_id`) |
| `META_APP_SECRET` | clave secreta de la app (solo servidor: canje del code y `/debug_token`) |
| `META_LOGIN_CONFIG_ID` | ID de la configuración de Facebook Login for Business (`config_id`) |
| `META_REDIRECT_URI` | `https://www.clubseminario.com.uy/api/instagram/callback`; tiene que coincidir con la URI válida de la app. Por defecto: `NEXT_PUBLIC_SITE_URL` + `/api/instagram/callback` |
| `INSTAGRAM_PUBLICACION_HABILITADA` | `true` para publicar lo aprobado; cualquier otro valor lo deja en espera |

El `state` del login se firma con `COMUNICACIONES_SECRET` (o `CRON_SECRET` si falta): tiene que estar cargada en el entorno donde se conecta. En un preview de Vercel, `META_REDIRECT_URI` tiene que ser la URL del preview (`https://<preview>/api/instagram/callback`) y estar también entre las URI de redirección válidas de la app de Meta.

### Pantalla `/comunicaciones/instagram`

La ve quien tiene `puede_ver` (super_admin, secretaría, tesorero, tienda). Conectar, desconectar y "Sincronizar ahora" son solo de secretaría y super_admin. La página lee todo de la base: nunca llama a Meta.

- Selector de cuenta (si hay más de una) y encabezado con foto, @usuario, último sync, permisos ("Solo métricas" o "Métricas + publicación"), aviso amarillo si el último sync falló y, si `INSTAGRAM_PUBLICACION_HABILITADA` no es `true`, "Publicación deshabilitada".
- Períodos: últimos 7 días, últimos 28 días (por defecto) o mes anterior. Terminan ayer. Cada métrica dice su período y hay una nota de que los últimos 2 días pueden estar incompletos.
- KPIs: seguidores al cierre del período y su variación; **alcance diario promedio** (promedio de los días con dato: el alcance no se puede sumar entre días); visualizaciones e interacciones (suma). Cada uno dice "con dato en X de Y días".
- Gráfico diario de alcance e interacciones. Un día sin dato queda como hueco, no como 0.
- Posts del período con sus totales acumulados a la última sincronización ("Totales al <fecha>"). Un post de más de 30 días muestra la fecha de su última foto.
- Un dato que falta se muestra "sin dato", nunca 0 (con menos de 100 seguidores Meta no devuelve algunas métricas).

**Sincronizar ahora** (server action `sincronizarInstagramAhora`): corre en el servidor la misma sincronización diaria del cron, solo para la cuenta seleccionada (`sincronizarCuentaAhora` en `instagram-worker.ts`). No pasa por la ruta del cron ni usa `CRON_SECRET`. Actualiza `ultimo_sync_at` y `ultimo_error` y muestra el resultado en un toast. Hace falta en los previews de Vercel, donde los crons no corren.

### Datos de demo (solo base local)

`supabase/seed-instagram-demo.sql` crea la cuenta `@clubseminario.demo` con 60 días de métricas y 14 posts, con algunos datos en NULL para ver los "sin dato". **No es una migración** y no se corre en rediseño ni en producción (se niega a correr si la base tiene cuentas reales conectadas).

```bash
psql postgresql://postgres:postgres@127.0.0.1:54322/postgres -f supabase/seed-instagram-demo.sql
```

Para sacarla: `DELETE FROM comunicaciones.ig_cuentas WHERE id = '00000000-0000-4000-8000-000000000a01';`
