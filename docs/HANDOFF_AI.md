# Handoff para una IA — Unyx ERP + Altosa

> Estado de datos verificado: **2026-11-18**. Esos conteos **no** incluyen el módulo de pedidos, Membership/RLS ni tablas nuevas; antes de tomar decisiones de datos vuelve a consultarlos con los comandos de este documento. No uses cifras históricas de otras secciones sin confirmarlas.
>
> **Ruta SaaS (Fase 0 aprobada, 2026-12-01).** Ver [`saas-fase-0.md`](./saas-fase-0.md). Altosa queda como integración dedicada del tenant Altosa; los nuevos tenants operan en el ERP. El modelo `User.companyId` actual es transitorio; el objetivo es `User` global + `Membership` + `PlatformAdmin`.
>
> **Fase 1A + 1B.1 + 1B.2 + 1B.3 + 1C + 1C.1 + 1C.2 implementadas (2026-12-03).** Membership + PlatformAdmin + TenantIntegration, auth con workspace activo, switch de empresa, permisos por membership, `companyId` en tablas hijas y RLS forzado por tenant con rol `unyx_app` + contexto transaccional. En producción son obligatorias `DATABASE_URL_APP` y `APP_DB_PASSWORD`. La Fase 1B.3 agrega invitaciones/aceptación de usuarios existentes y creación de workspaces; la Fase 1C agrega consola de plataforma, planes e impersonación auditada de solo lectura; 1C.1 aplica límites de plan y facturación manual; 1C.2 agrega suscripciones, recurrencia, dunning y webhook de conciliación. Queda pendiente 1C.3 (conectar pasarela real). Ver [`saas-fase-1.md`](./saas-fase-1.md).
>
> **Estado funcional actual (2026-12-01):** ERP multi-tenant (`Company` + `User` global + `Membership` + `PlatformAdmin`), permisos por workspace y RLS por `companyId`. Módulo de Pedidos en el ERP con flujo Lead → Contactos → Productos, lista y detalle reales; ver [`orders.md`](./orders.md). Altosa sigue dedicada al tenant Altosa; el catálogo/inventario nativo para tenants nuevos es Fase 2.

## 1. Repositorios y rutas

```text
D:\Trabajo\Unyx Solutions\Develop\unyx_erp
  frontend/  Next.js 14 (App Router)
  backend/   Express + Prisma (BFF del ERP)
  docs/      contexto, integraciones y este handoff
  deploy/    scripts de producción

D:\Trabajo\Unyx Solutions\Develop\Backends Clientes\altosa_infrastructure
  backend/   Express + Prisma + API del catálogo
  scripts/   migraciones, sync, feed, auditorías, backfill
```

Altosa es un proyecto separado con su propio PostgreSQL y su propia API key. El ERP **no** accede directamente a la base de Altosa.

**Alcance SaaS:** el tenant Altosa conserva su instancia dedicada. Los nuevos tenants no usan Altosa; su catálogo, inventario y operación viven en el ERP. Ver [`saas-fase-0.md`](./saas-fase-0.md).

## 2. Arquitectura e invariantes

```text
Navegador
  │ JWT del ERP
  ▼
ERP frontend (Next.js)
  │ BFF /api/v1/integrations/*
  ▼
ERP backend (Express)
  │ Prisma + tenant context (SET LOCAL app.company_id) + RLS
  ├── PostgreSQL ERP (unyx-postgres) ← auth, memberships, pedidos, operación
  │
  └── HTTP + x-api-key (solo tenant Altosa)
        ▼
      Altosa API (Express + Prisma)
        │
        ├── PostgreSQL Altosa  ← catálogo del tenant Altosa (legacy)
        ├── Contifico API       ← stock/precio y write-through
        └── Meta Graph API      ← catálogo y mapeo
```

RLS aplica a tablas de negocio con `companyId`; las tablas de auth/identidad
quedan fuera para permitir login/refresh/switch sin tenant activo.

Reglas que no se deben romper:

- **Tenant Altosa (legacy):** Altosa PostgreSQL sigue siendo la fuente de verdad de su catálogo mientras dure la integración dedicada.
- **Nuevos tenants SaaS:** el ERP es el system of record de catálogo, inventario, pedidos y operación; Altosa no se comparte ni se usa como catálogo global.
- El frontend habla **solo** con el BFF del ERP; nunca directo con Altosa, Meta o Contifico.
- El BFF habla con Altosa solo para el tenant Altosa; no se conecta directo a su PostgreSQL.
- Los tokens de Meta/Contifico/Kommo del tenant Altosa viven **solo** en el `.env` de Altosa. Los nuevos tenants usan `TenantIntegration` con secretos por tenant.
- El ERP no debe tener `CONTIFICO_API_KEY` global.
- No se borran productos/variantes físicamente desde el ERP. Se anulan (estado 3).
- **En Altosa**, no ejecutar `prisma migrate`; sus migraciones son SQL idempotente en `backend/prisma/sql` y se aplican con scripts. **En el ERP**, las migraciones son Prisma Migrate (`prisma migrate deploy`).

> **Nota de alcance:** las secciones de catálogo, Contifico, Meta, Kommo y n8n describen la operación del tenant Altosa (legacy). Los nuevos tenants no usan Altosa; su arquitectura objetivo está en [`saas-fase-0.md`](./saas-fase-0.md).

## 3. Estado actual verificado

Consulta usada: API de Altosa `/products` + `/external/links` (2026-11-06).

```text
Productos Altosa:            966
  activos:                   151
  inactivos:                 815

Variantes Altosa:           1239
  activas:                   284
  inactivas:                 955
  con meta_retailer_id:      447
  con contifico_id:          780
  activas con Meta:          193
  activas con Contifico:      59
  activas sin Contifico:     225
  activas sin Meta:           91
```

Contifico (catálogo real):

```text
API v2: ~1.371 productos (1.367 únicos tras deduplicar por id)
API v1:    784 productos (incompleta; NO usar para listar/buscar)
```

La integración lista/busca/sincroniza con **v2**. v1 se conserva para categorías y para leer/actualizar un producto por ID (el item por ID responde en v1 y v2).

WooCommerce:

```text
458 productos exportados
417 ya existían
 31 creados con meta_retailer_id
  8 creados sin meta ID (aún no existen en Meta)
  2 duplicados existentes (Romeo Beige/Gris; no se duplicaron)
```

Los 39 productos nuevos se crearon activos y, tras la normalización de taxonomía, quedan en las categorías canónicas (los no clasificables en **Otros / Otros**). Los 8 sin meta ID usan su SKU `WC-<id>` como ID de feed.

## 4. Módulo Productos: lo más importante

### 4.1 Modelo

- `products`: producto padre, categoría/subcategoría, estado, `is_active`, `palabras_clave`, plantilla Kommo.
- `product_variants`: variante, `sku`, `nombre` completo visible, `color`, precio, imagen, URL, especificaciones (stock), estado, `is_active`, `meta_retailer_id`, `contifico_id`/`contifico_sku`, `meta_mapping_locked`.
- `nombre` es el nombre visible completo. Se generó con `backfill-variant-names`:
  - `producto + color/atributo`.
  - `Estándar` o sin color → nombre del producto.
  - Bases sin color → slug de `url_producto` cuando existe (`base-redonda-eco` → `Base Redonda Eco`) o fallback material/dimensión.
  - Duplicados dentro del producto → sufijo SKU.
- `color` sigue siendo el atributo; puede ser NULL (bases).
- El stock se lee de `especificacionesAdicionales.stock`; el ERP ahora lo parsea correctamente.
- La fuente del stock en la UI se muestra como **Contifico**, **Contifico (no encontrado/inactivo/desactualizado)** o **Local / sin mapeo**.

### 4.2 Estados y borrado

- `estado_id`: `1 = activo`, `2 = inactivo`, `3 = anulado`.
- `is_active` se deriva: solo estado 1 está activo.
- **Eliminar en el ERP = anular**:
  - Producto y todas sus variantes pasan a estado 3.
  - Meta queda `out of stock`; Contifico queda `estado I`.
  - No se borra nada en Altosa/Meta/Contifico.
  - Aparece en el filtro **Actividad → Anulados**.
- **Borrado definitivo**: solo se permite para productos/variantes **anulados** y sin mapeos a Contifico/Meta (`DELETE ?permanent=true`). El resto sigue siendo anular.
- **Inactivar un producto** (estado 2) inactiva automáticamente todas sus variantes.
- **Inactivar una variante** solo afecta a esa variante.
- Guardar un producto/variante anulado con `isActive=false` **no lo restaura**; se requiere cambiar explícitamente a activo/inactivo.
- El toggle tiene confirmación antes de inactivar.
- Toggles: General (producto) y cada VariantCard (variante). Se aplican al pulsar **Guardar cambios**.

### 4.3 Edición y write-through

Al editar un producto o variante ya mapeado, Altosa actualiza Meta y Contifico:

- Producto: nombre, descripción, categoría/subcategoría en Altosa, estado.
- Variante: nombre, color, descripción, precio, imagen, estado.
- Meta recibe: `name`, `description`, `price` (entero en centavos), `image_url`, `url`, `availability`.
- Contifico recibe: `nombre`, `descripcion`, `pvp1`, `estado` (`A`/`I`) y, como `categoria_id`, **la subcategoría de Altosa** (`Sillas Tapizadas`, `Taburetes`, `Bases`, `Mesas`, etc.). Se busca por nombre exacto en Contifico; si no existe, se crea. Si la variante no tiene subcategoría, se conserva la categoría actual de Contifico.
- El nombre de la variante se propaga a Meta/Contifico.
- Renombrar un producto actualiza los nombres automáticos de sus variantes; los nombres manuales se conservan.
- Si el nombre de la variante era automático y se cambia el color, el nombre se actualiza; si era manual, se respeta.
- El SKU de una variante mapeada a Contifico/Meta **no se puede cambiar** desde Altosa.
- **Las actualizaciones externas son best-effort**: si Meta/Contifico falla, Altosa conserva el cambio local y el error queda en logs. La salud de mapeos no compara precio/descripción; solo mapeo/estado. Revisar logs si hace falta.
- **Guardar una variante no crea mapeos nuevos.** El auto-mapeo solo ocurre al crear producto/variante. Si el usuario quitó el mapeo de Meta o Contifico, editar la variante no lo vuelve a crear.
- **Quitar mapeo es persistente**:
  - Meta: `meta_retailer_id=NULL` + `meta_mapping_locked=true`. El sync de Meta no la vuelve a llenar.
  - Contifico: `contifico_id/contifico_sku=NULL` + `contifico_mapping_locked=true`. El sync de Contifico no la vuelve a enlazar por SKU/nombre.
  - “Restaurar sync automático” limpia el ID y pone el lock en `false` para que el próximo sync pueda mapearla.
- Crear producto/variante desde el ERP también intenta publish en Meta y crear/actualizar en Contifico.
- El formulario de variante envía `isActive` (bug corregido; antes no se guardaba el toggle).
- Crear una variante con `isActive=false` crea la variante en estado inactivo.

### 4.4 Categorías y palabras clave

- El formulario General tiene **dos dropdowns dependientes**: Categoría y Subcategoría.
- Fuente: `GET /api/v1/categories` de Altosa (vía BFF).
- Se guardan `categoryId`/`subcategoryId`; Altosa deriva la categoría desde la subcategoría.
- Se eliminó el campo “Línea” del formulario; el filtro del listado ahora es **Categoría** y usa categorías reales.
- **Taxonomía visible** (solo estas opciones en los dropdowns):
  - Categorías: `Sillas`, `Taburetes`, `Bases`, `Mesas`.
  - Subcategorías: `Sillas Tapizadas`, `Sillas de Plastico`, `Sillas de Oficina`, `Sillas Bistro y exterior`, `Taburetes`, `Bases`, `Mesas`.
  - `Otros/Otros` existe como categoría de sistema (`is_system=true`), oculta de los dropdowns, para sync/imports no clasificados.
  - Altosa normaliza cualquier categoría que llegue de Contifico, Meta, WooCommerce o sync legacy.
  - Administración: **Base de conocimiento → Categorías** (`/ai/knowledge-base/categories`) con crear/editar/activar/desactivar y conteo de productos. Quick-create `+ Nueva categoría` / `+ Nueva subcategoría` en los dropdowns del producto.
  - Crear categoría exige al menos una subcategoría inicial; crear subcategoría hereda la categoría seleccionada.
  - La migración `taxonomy_admin.sql` agrega `is_active`, `is_system`, `sort_order`, crea/renombra `Otros/Otros` de sistema y fija el orden; usa `id_categoria` como PK.
  - API Altosa: `GET /api/v1/categories` (visibles), `GET /api/v1/categories?scope=admin` (administración), `POST/PATCH/DELETE /api/v1/categories`, `POST/PATCH/DELETE /api/v1/subcategories`. BFF: mismas rutas bajo `/api/v1/integrations/altosa`; mutaciones con `products.update`.
  - Al guardar un producto desde el ERP, `updateTaxonomy=true` resuelve la categoría/subcategoría **por nombre exacto**, así las categorías nuevas creadas por el usuario se conservan. El sync automático de Contifico/Meta sigue normalizando y lo desconocido cae en `Otros/Otros`.
- **Palabras clave / sinónimos**:
  - Se guardan en `products.palabras_clave` (JSON).
  - `NULL` = nunca tuvo palabras propias; el ERP muestra sugerencias derivadas.
  - `[]` = el usuario las borró todas.
  - Se pueden agregar/quitar y persisten al guardar.
  - El buscador del ERP las usa; también la búsqueda de Altosa.

### 4.5 Imágenes, stock y salud

- La fila de producto usa la primera variante que tenga `imagenUrl` (incluye inactivas).
- La fila de variante y la VariantCard muestran la imagen de la variante.
- `next.config.mjs` permite `altosamobiliario.com`, `api.altosamobiliario.com` y wildcards.
- La tabla de variantes muestra:
  - Activa: borde izquierdo azul.
  - Inactiva: fondo gris suave + borde gris + badge **Inactiva**.
  - Anulada: fondo rosa suave + badge **Anulada**.
  - Sin atenuar texto/imágenes (nada de `grayscale` u opacity global).
- La VariantCard del panel derecho también tiene fondo gris suave si inactiva y rosa suave si anulada.
- **El stock es cacheado**: `product_variants.especificacionesAdicionales.stock` se actualiza con el sync de Contifico, no al mapear. Mapear una variante no trae stock inmediato; el cron corre cada 15 min. Para forzarlo: `bash scripts/contifico-sync.sh --apply --only-sku=SKU`. Si no hay `stock` en specs, el mapper muestra 0 (pendiente de sync).
- La salud externa:
  - Busca por `contifico_id`, luego `contifico_sku`/`sku`, luego nombre normalizado.
  - `missing` = no encontrado por ID/código/nombre → UI **“Contifico no encontrado”**, no “eliminado”.
  - Si el ID cambió pero el código/nombre existe → `mismatch` **“Contifico desactualizado”**.
  - Solo analiza variantes activas.
  - No detecta diferencias de precio/descripción.

### 4.6 Rate limit y requests del detalle

- Guardar variantes envía solo las que cambiaron (comparación contra `product.variants`), no todas.
- El detalle actualiza el cache del producto y marca `['products']` como stale con `refetchType: 'none'`; la lista completa (≈10 páginas con 966 productos) se refresca una sola vez al cerrar el panel, no en cada edición.
- Los cambios de mapeo actualizan el cache local del detalle y no fuerzan un refetch del producto.
- Resultado: una edición normal consume ~1 PATCH en vez de N PATCH + 10 GET del catálogo. Si se agregan mutaciones nuevas, seguir este patrón para no agotar el límite global del ERP (300/15 min).

## 5. Contifico: detalles críticos

- La configuración `CONTIFICO_API_URL` está en v1.
- **Listado/búsqueda/sync usan v2**; categorías por v1; lectura/actualización por ID funciona en v1 y v2.
- v1 devolvía solo 784 productos; v2 devuelve ~1.367. Por eso antes no aparecían productos como Liliana (`XS-2887T`).
- La búsqueda v2:
  - `search` rápido por **nombre**.
  - No busca por SKU; para SKU/código de barra se descarga el catálogo completo cacheado 30 s y se filtra localmente.
  - Primera búsqueda por SKU puede tardar ~20 s; por nombre es rápida.
- El sync descarga v2 en paralelo (5 páginas concurrentes) para entrar en timeout (~21 s).
- `createMissing=false` por defecto: los productos que no están en Altosa se cuentan como `ignored` y no se crean.
- `createMissing=true` crea producto padre + variante inactivos.
- Las variantes con `contifico_mapping_locked=true` no se reasignan por SKU/nombre; solo se actualizan si coinciden por `contifico_id`. Las bajas explícitas desde el ERP quedan así y no reaparecen en la siguiente corrida.
- Hay ~583 productos de Contifico que no están en Altosa (conteo aproximado; recalcular antes de importar). Se pueden importar con:
  ```bash
  bash scripts/contifico-sync.sh --dry-run --create-missing --match-by-name
  bash scripts/contifico-sync.sh --apply --create-missing --match-by-name
  ```
  o desde la bandeja **Sincronizar externos** del ERP.
- No usar `--prune` en cron: desactiva lo que no venga en la corrida.
- El write-through de edición usa v1 por ID; el item por ID de un producto v2 responde correctamente en v1.

## 6. Meta: feed y mapeo

- El mapeo vive en `product_variants.meta_retailer_id`; `meta_mapping_locked` protege mapeos manuales.
- El feed CSV es la fuente masiva para Commerce Manager:
  - URL: `https://api.altosamobiliario.com/feeds/meta-catalog.csv`
  - Basic Auth: `META_FEED_USER` / `META_FEED_PASSWORD` (solo Altosa).
  - El BFF del ERP puede leerlo con `x-api-key`.
  - Scopes: `published` (default), `meta`, `active`, `all`.
  - Columnas exactas de `meta_plantilla_catalogo.csv`; precio con punto decimal (`59.00 USD`).
  - Omite filas sin precio/imagen/link; headers `X-Feed-Rows`/`X-Feed-Skipped` y logs.
  - El botón **Descargar CSV Meta** llama al BFF `/api/v1/integrations/altosa/meta-feed.csv?scope=published` (descarga directa de Altosa). El feed público del ERP usa `scope=active` y se sirve en `/api/integrations/meta/catalog.csv`.
- En Commerce Manager: “Utiliza una URL”, usuario/clave, primero **Actualiza tu lista**, luego **Reemplaza** si se quiere limpiar lo que no esté en el feed.
- No se borra Meta desde el ERP; anular deja `out of stock`, no elimina.
- 10 productos activos de Contifico sin vínculo detectados antes eran duplicados por nombre/SKU viejo; revisar reportes antes de remapear.

## 7. WooCommerce

- JSON: `woo_commerce/productos_woocommerce.json` (458 productos simples).
- Script: `scripts/woocommerce-reconcile.mjs`.
- Cruza por `WC-<id>` (`meta_retailer_id`), luego slug y nombre.
- Dry-run por defecto; `--apply` crea faltantes.
- Resultado: 417 existentes + 31 con meta ID + 8 sin meta ID + 2 duplicados existentes.
- Los 8 sin meta ID se publican en el feed con su SKU estable `WC-<id>`.

## 8. Deploy

Orden obligatorio: **Altosa primero**, luego ERP.

```bash
cd /docker/altosa_infrastructure
sudo bash update.sh --api-only

# Usa la MISMA ruta/proyecto Compose de la instalación actual.
# En el VPS actual: /docker/unyx_erp; verifica antes con docker inspect.
cd /docker/unyx_erp
sudo bash deploy/deploy-prod.sh
```

- **`update.sh` no descarga código**: reconstruye lo que ya está en
  `/docker/altosa_infrastructure/backend/src`. Antes de ejecutarlo hay que
  actualizar el checkout (`git pull`) o usar `deploy.ps1`, que sube el working
  tree. Si sólo se corre `update.sh`, se reconstruye la versión vieja.
- La migración `taxonomy_admin.sql` usa `id_categoria` como PK de `categories`;
  si falla, `update.sh` se detiene antes de reconstruir la API.

- `update.sh` aplica migraciones SQL idempotentes de Altosa:
  - `variant_nombre.sql` (`product_variants.nombre`)
  - `product_keywords.sql` (`products.palabras_clave`)
  - `contifico_mapping.sql` (`contifico_id`, `contifico_sku`, `contifico_mapping_locked`)
  - `taxonomy_admin.sql` (`is_active`, `is_system`, `sort_order` + `Otros/Otros` de sistema)
  - más las de Meta/Kommo existentes.
- El deploy de Altosa recompila la API y ejecuta el backfill de nombres.
- La taxonomía se administra desde `Base de conocimiento → Categorías` en el ERP; no hay script de purga que ejecutar en cada deploy.
- El deploy del ERP no requiere migración nueva.
- Si se ejecuta por git: commit/push primero. Si se usan los scripts `deploy.ps1`/`deploy-prod.ps1`, suben el working tree.
- El `.env` de Altosa debe tener `META_FEED_USER`/`META_FEED_PASSWORD` para el feed Basic Auth; el compose las pasa al contenedor.
- No commitear `.env` ni tokens.

## 9. Comandos útiles

Conteos actuales (API Altosa):

```bash
# En el VPS, con .env cargado
set -a; . ./.env; set +a
curl -s -H "x-api-key: $ALTOSA_API_KEY" \
  "$ALTOSA_PUBLIC_URL_BASE/api/v1/products?page=1&pageSize=1&active=true" | jq '.meta.total'
```

Auditoría Contifico vs Altosa:

```bash
cd /docker/altosa_infrastructure
bash scripts/contifico-parity.sh --only-active --fail-on-mismatch
# completa:
bash scripts/contifico-parity.sh
```

Backfill de nombres:

```bash
bash scripts/backfill-variant-names.sh
bash scripts/backfill-variant-names.sh --apply
```

Taxonomía: administrar desde `Base de conocimiento → Categorías` (`/ai/knowledge-base/categories`). No volver a ejecutar scripts de purga sobre datos ya curados.

Feed:

```bash
set -a; . ./.env; set +a
curl -sS -u "$META_FEED_USER:$META_FEED_PASSWORD" -D - -o /tmp/meta.csv \
  "https://api.altosamobiliario.com/feeds/meta-catalog.csv?scope=active"
head -n 2 /tmp/meta.csv
```

Pruebas de código:

```bash
# Altosa
cd /docker/altosa_infrastructure/backend
pnpm type-check && pnpm build

# ERP backend
cd /docker/unyx_erp/backend
pnpm type-check && pnpm build

# ERP frontend
cd /docker/unyx_erp/frontend
pnpm type-check && pnpm lint && pnpm build
```

## 10. Pendientes y riesgos actuales

1. **~583 productos Contifico v2 no están en Altosa**; decidir e importar. Liliana ya se puede buscar/mapear.
2. **225 variantes activas sin Contifico**: decidir si se mapean/crean o quedan con stock local.
3. **91 variantes activas sin Meta**: decidir si se mapean o no.
4. Los 2 duplicados Woo Romeo Beige/Gris ya existen; no duplicar.
5. Los 8 Woo sin meta ID se publican con SKU; mapear cuando Meta los cree.
6. La salud externa no valida precio/descripción; el write-through best-effort puede fallar en silencio salvo logs. Considerar warnings en la respuesta/UI.
7. El feed omite variantes sin precio/imagen/link; revisar `X-Feed-Skipped`.
8. `updated_at` no mide la última sync (el schema no usa `@updatedAt`); considerar `last_synced_at`.
9. La primera búsqueda Contifico por SKU tarda ~20 s; cachear/avisar en UI si molesta.
10. Borrado definitivo: solo para productos/variantes anulados y sin mapeos a
    Contifico/Meta (`DELETE ?permanent=true`). El resto sigue siendo anular.
11. `product_variants.precio_usd` ya es `NUMERIC(14,4)` y existe
    `porcentaje_iva` (default 15), más las columnas generadas `iva_usd` y
    `precio_con_iva` (se recalculan solas). `precio_usd` es el subtotal sin IVA
    que va a Contifico; `precio_con_iva` es el valor final para la IA. El ERP
    muestra ambos. Aplicar `scripts/apply-variant-price-iva-migration.sh` en
    Altosa antes de desplegar el ERP. Los workflows de IA no se modifican en
    este repo; deben consultar las nuevas columnas cuando se actualicen.
12. Verificar `git status` antes de desplegar. El deploy por scripts sube el working tree; el deploy por git exige commit/push. Recordar que `update.sh` no actualiza el código por sí solo. La migración de taxonomía ya fue corregida a `id_categoria` y validada de forma idempotente.

## 11. Auth multi-tenant (ERP) — estado actual

Desde el 2026-12-03 (Fases 1A/1C.2):

- `Company` es el workspace; `User` es identidad global; `Membership` une
  usuario + empresa + rol (`isOwner`, `status`). Un usuario puede pertenecer a
  varias empresas.
- Login/refresh/me devuelven `memberships[]` y `activeMembershipId`; el JWT
  incluye `companyId`, `membershipId`, `role`, `isOwner`, `isSuperAdmin`.
- `POST /api/v1/auth/switch-company` valida la membership y rota la sesión.
- Permisos por membership, no por todos los roles del usuario.
- `isSuperAdmin` ya **no** omite permisos ni company scope. `PlatformAdmin` es
  un guard independiente por `userId` y solo accede al plano de plataforma.
- RLS: tablas de negocio con `companyId`, rol `unyx_app` y contexto por request.
  Tablas de auth/identidad quedan fuera de RLS para login/refresh/switch.
- `User.companyId`, `User.role` y `UserRole` siguen como legado de transición.
- Invitaciones (1B.3): se puede invitar a un email con cuenta existente;
  `GET /auth/invitation/:token` informa `accountExists` y
  `POST /auth/accept-invitation` une al usuario autenticado (mismo email) sin
  duplicar `User`, emitiendo sesión del workspace invitado. Los correos siguen
  usando `/register?invite=<token>` por compatibilidad de despliegue; el flujo
  de cuenta existente continúa en `/invite/<token>` tras iniciar sesión.
- Workspaces (1B.3): `POST /api/v1/auth/workspaces` crea empresa `TRIAL`, roles
  y membership owner para la cuenta actual, y devuelve sesión con el workspace
  nuevo activo. UI en `CompanySwitcher`.
- Plataforma (1C): `requirePlatformAdmin` + consola `/platform`; endpoints
  `/api/v1/platform/companies`, `/plans`, `/audit` e impersonación.
- Impersonación (1C): sesión separada en cookie `unyx_impersonation_token`,
  token con `impersonatedById`, solo lectura y auditoría inicio/fin. Las
  escrituras se bloquean con `impersonationGuard`.
- Planes (1C): tabla `plans`, `Company.planId`, seed Starter/Pro/Enterprise y
  asignación desde la consola.
- Límites (1C.1): `maxUsers` en invitación/aceptación y `maxMonthlyOrders` en
  creación de pedidos, con advisory lock por empresa. `maxWarehouses` espera el
  endpoint de bodegas.
- Facturación (1C.1): `PlatformInvoice` + emisión manual en la consola; el Owner
  consulta `/api/v1/billing/invoices` y la página de billing.
- Suscripciones (1C.2): `CompanySubscription`, `BillingPayment`,
  `BillingWebhookEvent`; `pnpm billing:run` / `POST /platform/billing/run`
  generan recurrencia y dunning. Webhook normalizado HMAC en
  `/api/v1/billing/webhooks/:provider`. Falta conectar el proveedor real
  (1C.3).
- Endpoints: `/api/v1/auth/*` (incluye `/workspaces`), `/api/v1/users`,
  `/api/v1/invitations`, `/api/v1/platform/*`, `/api/v1/billing/*`.
- Detalle completo: `docs/auth-multi-tenant.md` y `docs/saas-fase-1.md`.

Regla: **no leer `companyId` de parámetros/body del cliente**; siempre del
JWT inyectado por `authenticate`.

### 11.1 Módulo de Pedidos

- Los pedidos viven en `unyx-postgres`; el ERP es dueño de estado, historial y
  snapshot comercial.
- Flujo de creación: Lead Kommo → contactos → productos Altosa → `DRAFT`.
- Endpoints: `POST/GET /api/v1/orders`, `GET /api/v1/orders/:idOrNumber`,
  `PATCH /api/v1/orders/:id/status`.
- Estados: `DRAFT`, `NEGOTIATION`, `RESERVED`, `PICKING`, `DISPATCHED`,
  `IN_TRANSIT`, `DELIVERED`, `CANCELLED`.
- `RESERVED` revalida precio/stock; cambios de precio requieren
  `acceptPriceChanges=true`; Kommo se actualiza best-effort (nota).
- Frontend: lista real, panel Lead → Contactos → Productos y detalle real. Se
  eliminaron los mocks de pedidos y las secciones mock de pago/logística.
- Detalle completo: [`orders.md`](./orders.md).

## 12. Feed CSV de Meta

El generador sigue en Altosa. El ERP lo consume, cachea en `meta_catalog_feed`
y publica `GET /api/integrations/meta/catalog.csv` con Basic Auth para Meta.
Administración: **Ajustes → Integraciones → Meta Commerce**.
Detalle, variables y pruebas: `docs/meta-feed.md`.

## 13. Contifico: descripción y push masivo

- `product_variants.descripcion` es la descripción comercial para IA/catálogo;
  **no** se envía a Contifico.
- `product_variants.descripcion_contifico` (vacía por defecto) es la única que
  se envía como `descripcion` al producto plano de Contifico. Contifico ignora
  `""` y `null`; para limpiar la descripción se envía un espacio (`" "`).
- **Guardar en Contífico** (página Productos) hace push por lotes de 50 con
  cursor: nombre, `descripcion_contifico`, precio, IVA y categoría. No envía
  stock, no crea ítems, incluye mapeos por `contificoId` o `contificoSku` y
  **conserva el estado activo/inactivo de Contifico** (`preserveEstado`).
- **Actualizar Contífico** sigue siendo el pull (precio/stock/specs) desde
  Contifico hacia Altosa/ERP.
- Endpoints: Altosa `POST /api/v1/contifico/push`; BFF
  `POST /api/v1/integrations/contifico/push` (permiso `products.update`).
- Limpieza puntual por consola:
  `pnpm run clear:contifico-descriptions -- --apply` (dry-run sin `--apply`).
- Modelo Meta: feed CSV `scope=active`; `META_API_CREATE_ENABLED=false` evita
  crear ítems por API al dar de alta; la API solo actualiza existentes y el
  feed crea los nuevos.

## 14. Reglas para la próxima IA

- No inventar conteos: consultar la API/SQL.
- No tocar mapeos Meta/Contifico de producción sin respaldo y confirmación.
- No agregar `CONTIFICO_API_KEY` al ERP.
- No cambiar la semántica de estados ni permitir borrado definitivo fuera de
  las condiciones: ítem anulado y sin mapeos a Contifico/Meta.
- No modificar campos de otro dominio (Kommo, auth, inventario) sin coordinarlo.
- Mantener español, componentes y estilo existentes.
- Respetar `products.read`/`products.update`.
- No commitear salvo que el usuario lo pida.
- Si se cambia el esquema Altosa, agregar SQL idempotente + wrappers + healthcheck/reset y actualizar este handoff.
