# Feed CSV de Meta Commerce (ERP)

> Estado: 2026-11-13. El generador CSV sigue viviendo en Altosa; el ERP solo
> lo consume, cachea y publica con credenciales propias. No hay un segundo
> generador ni cambios a la plantilla de Meta.

## 1. Arquitectura

```text
Meta Commerce Manager
        │  GET HTTPS + Basic Auth
        ▼
ERP: /api/integrations/meta/catalog.csv
        │  (caché persistente en PostgreSQL)
        ▼
ERP: meta_catalog_feed (CSV + estado + credenciales cifradas)
        │  x-api-key ALTOSA_API_KEY
        ▼
Altosa: /feeds/meta-catalog.csv  → buildMetaFeed(scope=active)
```

- El ERP **no** reimplementa el CSV: llama a la función existente de Altosa a
  través de su feed interno y guarda el resultado.
- El scope es `active`: solo variantes activas cuyo producto padre también está
  activo. Las variantes inactivas o anuladas no se publican; la API de Meta se
  encarga de marcarlas fuera de stock o eliminarlas si corresponde.
- Modelo híbrido: **el feed crea los ítems nuevos**; la Graph API solo
  actualiza ítems existentes. `META_API_CREATE_ENABLED=false` desactiva la
  creación automática por API al crear productos/variantes.
- La tabla `meta_catalog_feed` es global por despliegue (el catálogo Altosa es
  global, no por empresa).
- El CSV se guarda en PostgreSQL, por lo que persiste ante reinicios de
  contenedores. No se usa el filesystem efímero de Docker.

## 2. Endpoint público

```http
GET /api/integrations/meta/catalog.csv
```

- Protocolo: HTTPS (Traefik termina TLS; el endpoint interno es HTTP).
- Autenticación: HTTP Basic.
- Usuario por defecto: `altosa_meta_feed`.
- Contraseña: generada con `crypto.randomBytes(24).toString('base64url')` y
  almacenada cifrada con AES-256-GCM.
- Respuesta correcta:

```http
HTTP/1.1 200 OK
Content-Type: text/csv; charset=utf-8
Content-Disposition: attachment; filename="altosa_meta_catalog.csv"
Cache-Control: no-store
ETag: "..."
X-Feed-Rows: 123        # variantes exportadas
X-Feed-Skipped: 4       # variantes omitidas
X-Feed-Generated-At: 2026-11-13T...
X-Feed-Stale: false
```

- Sin credenciales o credenciales incorrectas:

```http
HTTP/1.1 401 Unauthorized
WWW-Authenticate: Basic realm="ALTOSA Meta Catalog"
Content-Type: text/plain; charset=utf-8

Unauthorized
```

- Si no hay ninguna versión válida y la generación falla:

```http
HTTP/1.1 503 Service Unavailable
```

- Si hay una versión anterior válida y falla la regeneración, se devuelve la
  última versión con `X-Feed-Stale: true` (nunca se publica un archivo vacío o
  incompleto).
- `If-None-Match` soporta `304 Not Modified`.
- La contraseña y `Authorization` no se registran en logs (`pino` ya redacta
  `req.headers.authorization`).

## 3. Administración

Rutas autenticadas con JWT del ERP y rol `OWNER`/`ADMIN`:

| Método | Ruta | Uso |
|---|---|---|
| GET | `/api/v1/integrations/meta/feed/status` | Estado, URL y credenciales actuales |
| POST | `/api/v1/integrations/meta/feed/regenerate` | Forzar regeneración del CSV |
| POST | `/api/v1/integrations/meta/feed/credentials/rotate` | Regenerar contraseña |
| GET | `/api/v1/integrations/meta/feed/download` | Descargar el CSV actual |

`status` devuelve la contraseña descifrada solo a administradores y con
`Cache-Control: no-store`. La rotación invalida inmediatamente las credenciales
anteriores.

UI: **Ajustes → Integraciones → Meta Commerce**.

## 4. Caché y regeneración

- TTL por defecto: 900 segundos (`META_FEED_CACHE_TTL_SECONDS`).
- Si el feed estaba usando `published`, tras desplegar este cambio hay que
  forzar **Actualizar CSV** o esperar al TTL para que el archivo pase a
  `active`.
- El CSV se marca como desactualizado (`stale=true`) cuando desde el ERP:
  - se crea/actualiza/elimina un producto;
  - se crea/actualiza/elimina una variante;
  - se cambia precio, stock, imagen o mapeos;
  - se crea/actualiza/elimina una categoría o subcategoría;
  - se importan productos externos.
- Si el catálogo cambia directamente en Altosa (sync de Contifico u otro
  proceso), el ERP lo detecta por TTL como máximo.
- Dos regeneraciones simultáneas se deduplican en el proceso del backend.
- Si el backend se reinicia durante una generación, el estado `GENERATING`
  queda huérfano; a los 2 minutos se considera vencido y se reintenta.
- La escritura es atómica a nivel de fila: solo se actualiza `csv` después de
  validar encabezado y al menos una fila de datos.

## 5. Variables de entorno

```env
# Opcional. Clave de 32+ caracteres para cifrar la contraseña del feed.
# Si se omite se deriva de JWT_REFRESH_SECRET.
META_FEED_ENCRYPTION_KEY=

# Opcional. TTL del CSV cacheado en segundos (default 900).
META_FEED_CACHE_TTL_SECONDS=900
```

La URL pública del feed se construye con `APP_PUBLIC_URL`:

```text
${APP_PUBLIC_URL}/api/integrations/meta/catalog.csv
```

## 6. Despliegue

1. Altosa debe estar desplegado con su feed interno funcionando
   (`/feeds/meta-catalog.csv` y `ALTOSA_API_KEY` compartida).
2. ERP: el backend ejecuta `prisma migrate deploy` al arrancar y aplica
   `20261113190000_meta_catalog_feed`.
3. No hace falta migración manual ni seed: la configuración se crea al abrir
   **Meta Commerce** o al recibir la primera petición del feed.
4. Reiniciar el contenedor del backend no pierde CSV ni credenciales.

## 7. Configuración en Meta Commerce Manager

1. Ir a **Catálogos → Fuente de datos → Añadir fuente de datos → URL programada**.
2. Pegar la URL que muestra el ERP.
3. Configurar autenticación con usuario y contraseña del ERP.
4. Elegir la frecuencia de actualización permitida por la cuenta.
5. Meta descargará el CSV y procesará altas, cambios y bajas.

## 8. Pruebas

| ID | Prueba | Resultado esperado |
|---|---|---|
| TEST_01 | GET con credenciales correctas | 200 + CSV |
| TEST_02 | GET sin credenciales | 401 + `WWW-Authenticate` |
| TEST_03 | GET con contraseña incorrecta | 401 |
| TEST_04 | Editar producto desde ERP y esperar TTL | CSV actualizado |
| TEST_05 | Editar variante | CSV refleja cambio y conserva IDs |
| TEST_06 | `POST /feed/regenerate` | Nueva versión y fecha actualizada |
| TEST_07 | Simular fallo de Altosa | Conserva CSV anterior, `stale=true` |
| TEST_08 | Reiniciar backend | CSV y credenciales persisten |
| TEST_09 | Rotar contraseña | Credenciales anteriores dejan de funcionar |
| TEST_10 | Configurar URL en Meta | Meta descarga y procesa el CSV |

Comandos útiles:

```bash
curl -u 'altosa_meta_feed:CONTRASEÑA' -I \
  https://altosa-test.erp.unyxsolutions.com/api/integrations/meta/catalog.csv
```

```sql
SELECT id, username, status, stale, rows, skipped,
       generated_at, last_downloaded_at, last_error
FROM meta_catalog_feed;
```
