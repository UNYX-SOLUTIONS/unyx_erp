# Unyx ERP — Guía de despliegue (VPS + Docker + Traefik)

Guía paso a paso para desplegar el ERP en un VPS Linux usando Docker Compose y
Traefik como reverse proxy. Los comandos locales son **PowerShell** (Windows) y
los del VPS son **bash** (SSH vía PuTTY).

---

## 1. Arquitectura

```
Internet
   │  https://unyx-erp.example.com
   ▼
Traefik (VPS ERP, red traefik-public, Let's Encrypt)
   ├── Host(...) && PathPrefix(/api) → unyx-backend:4000 (Express + Prisma)
   └── Host(...)                     → unyx-frontend:3000 (Next.js standalone)
                                            │
                                            ▼
                             unyx-postgres:5432 (solo red interna)
                             volumen: unyx_pgdata

unyx-backend ──► altosa-api pública (x-api-key) ──► PostgreSQL Altosa/pgvector
                                                      ├──► Meta / Kommo / Contifico
```

- Contifico conserva el histórico y el stock. **Altosa es la dueña del cliente y
  del token de Contifico**, ejecuta el sync y el write-through de los campos
  soportados. El ERP es la consola de administración y **solo llama a Altosa**;
  ya no tiene `CONTIFICO_API_KEY`.
- El ERP escribe en su base (`unyx_erp`) **y** en Altosa a través de su API.
  Kommo consume Altosa por el flujo existente.
- `DATABASE_URL_ALTOSA` solo se usa para el ETL legado; el sync nuevo usa la API.
- `kb_products` (productos padre) + `kb_product_variants` (variantes).
- Postgres y backend NO exponen puertos al exterior: solo Traefik enruta.

### Qué archivo `.env` se usa en cada entorno

| Archivo | Dónde vive | Quién lo lee | ¿Es producción? |
|---|---|---|---|
| `backend/.env` | Tu PC (repo local) | `pnpm dev` del backend (`dotenv`) | **No** |
| `backend/.env.example` | Repo | Plantilla para crear `backend/.env` local | No |
| `.env.production` | VPS: `/opt/unyx-erp/.env.production` | `deploy-prod.sh` y `docker compose --env-file` | **Sí, el único** |
| `.env.production.example` | Repo | Plantilla para crear el `.env.production` del VPS | No |
| `.env` (raíz) | Tu PC | Docker Compose de desarrollo (`docker-compose.yml`) | No |
| `.env.deploy` | VPS de pruebas | `docker-compose.test.yml` / `deploy-test.sh` | No (es test) |

- En producción **solo** se usa `/opt/unyx-erp/.env.production`. No crees ni
  edites `/opt/unyx-erp/backend/.env`: no se copia a la imagen y no se lee.
- `deploy-prod.ps1` empaqueta el código excluyendo `.env*`; no sube tu
  `backend/.env` ni un `.env.production` local. El `.env.production` del VPS se
  conserva y se edita directamente allí.
- El contenedor `unyx-backend` recibe las variables desde
  `docker-compose.prod.yml` (`environment:`), no desde un archivo dentro del
  contenedor.
- Si cambias variables en `.env.production`, recrea el backend:
  `sudo bash deploy/deploy-prod.sh --skip-build`.
- Si cambias `UNYX_DOMAIN` o código del frontend, ejecuta el deploy completo
  (sin `--skip-build`) para reconstruir la imagen.

---

## 2. Prerrequisitos en el VPS

- Docker + Docker Compose instalados.
- Traefik corriendo en la red externa `traefik-public` con certresolver `letsencrypt`
  y entrypoints `web` / `websecure`.
- Registro DNS del dominio (`unyx-erp.example.com`) apuntando al IP del VPS.
- Acceso SSH (PuTTY). Firewall (ufw) permitiendo 22, 80 y 443 únicamente.
- **altosa-api desplegada** y accesible desde el ERP (URL pública del subdominio).
  Su `ALTOSA_API_KEY` debe ser la misma que `ALTOSA_API_KEY` de este `.env.production`.
- **Credenciales de Contifico**: viven **solo** en el `.env` de Altosa
  (`CONTIFICO_API_KEY`). El `.env.production` del ERP ya no las necesita.
- `DATABASE_URL_ALTOSA` solo si vas a usar el ETL legado; el sync de inventario
  usa la API de Altosa.

Si la red no existe todavía, crearla una vez:

```bash
docker network create traefik-public
```

---

## 3. Primer despliegue

### 3.0 Despliegue rápido con scripts (recomendado)

**Paso 1 — Altosa (su VPS).** Desde Windows, en el repo de Altosa:

```powershell
cd "D:\Trabajo\Unyx Solutions\Develop\Backends Clientes\altosa_infrastructure"
.\deploy.ps1 -VpsHost <ALTOSA_VPS_IP> -PublicDomain api.altosamobiliario.com
```

Anota los dos valores que imprime al final:

```text
ALTOSA_API_URL=https://api.altosamobiliario.com
ALTOSA_API_KEY=<key generada>
```

Si vas a usar las **plantillas de Kommo**, agrega también en el `.env` de
Altosa y ejecuta `sudo bash update.sh`:

```env
KOMMO_API_URL=https://altosa.kommo.com
KOMMO_API_KEY=<token de larga duración>
```

**Paso 2 — ERP (su VPS).** En `/opt/unyx-erp`, crea `.env.production` desde
`.env.production.example` y completa:

- `UNYX_DOMAIN`, `POSTGRES_*`, `JWT_*`
- `APP_PUBLIC_URL` con el dominio público del ERP (se usa en los enlaces de invitación)
- `COOKIE_SECURE=true` (el refresh token viaja en cookie httpOnly sobre HTTPS)
- `SMTP_*` opcional para enviar invitaciones por correo (sin SMTP el enlace se devuelve en la API)
- `ALTOSA_API_URL` y `ALTOSA_API_KEY` con los valores del paso 1
- `DATABASE_URL_ALTOSA` solo si usarás el ETL legado

> `CONTIFICO_API_KEY` ya no se configura en el ERP. Si tu `.env.production`
> todavía la tiene, puedes eliminarla: el backend no la lee.

Protege el archivo: `chmod 600 /opt/unyx-erp/.env.production`.

Luego, desde Windows:

```powershell
cd "D:\Trabajo\Unyx Solutions\Develop\unyx_erp"
.\deploy\deploy-prod.ps1 -VpsHost <ERP_VPS_IP>
```

O en el VPS:

```bash
cd /opt/unyx-erp
chmod +x deploy/*.sh
./deploy/deploy-prod.sh
```

**Paso 3 — Backfill de mapeos y sync de Contifico.** El sync ya no corre en el
VPS del ERP: Altosa es la dueña de la API y del token.

Primero, una sola vez desde el ERP (copia `sourceRowKey = contifico:<id>` del
staging local a Altosa, sin llamar a Contifico):

```bash
cd /opt/unyx-erp
docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec -T unyx-backend node dist/scripts/backfill-altosa-mappings.js
```

Después, el sync programado/manual en el VPS de Altosa:

```bash
cd /ruta/altosa_infrastructure
bash scripts/contifico-sync.sh --dry-run --match-by-name
bash scripts/contifico-sync.sh --apply --match-by-name
```

Los scripts son idempotentes: para actualizar, vuelve a ejecutar el despliegue.

Los pasos manuales de 3.1 a 3.5 quedan como alternativa/diagnóstico.

### 3.1 Subir los archivos (desde PowerShell)

```powershell
# Crear el paquete de despliegue (excluye node_modules y artefactos)
cd "D:\Trabajo\Unyx Solutions\Develop\unyx_erp"
$dest = "$env:TEMP\unyx-deploy"
Remove-Item -Recurse -Force $dest -ErrorAction SilentlyContinue
New-Item -ItemType Directory -Path $dest | Out-Null
Copy-Item docker-compose.prod.yml, .env.production.example $dest
Copy-Item deploy $dest\deploy -Recurse
Copy-Item backend $dest\backend -Recurse
Copy-Item frontend $dest\frontend -Recurse
Remove-Item -Recurse -Force "$dest\backend\node_modules", "$dest\backend\dist", "$dest\frontend\node_modules", "$dest\frontend\.next" -ErrorAction SilentlyContinue

# Subir al VPS con pscp (PuTTY). Reemplaza usuario@IP y la clave.
# pscp -r -i C:\ruta\clave.ppk $dest\* usuario@IP:/opt/unyx-erp/
```

### 3.2 En el VPS (SSH / PuTTY)

```bash
sudo mkdir -p /opt/unyx-erp /backups
cd /opt/unyx-erp

# Crear el .env.production real a partir de la plantilla y editarlo
cp .env.production.example .env.production
nano .env.production
#   - UNYX_DOMAIN: tu dominio real
#   - POSTGRES_PASSWORD: clave fuerte
#   - JWT_ACCESS_SECRET / JWT_REFRESH_SECRET: secretos largos y distintos
#   - ALTOSA_API_URL / ALTOSA_API_KEY: URL pública y key de altosa-api
#   - DATABASE_URL_ALTOSA: solo si usarás el ETL legado

# Construir y levantar
docker compose --env-file .env.production -f docker-compose.prod.yml build
docker compose --env-file .env.production -f docker-compose.prod.yml up -d

# Verificar estado
docker compose --env-file .env.production -f docker-compose.prod.yml ps
docker compose --env-file .env.production -f docker-compose.prod.yml logs -f unyx-backend
```

Las migraciones de Prisma se aplican automáticamente al arrancar el contenedor
(`prisma migrate deploy` en el CMD). Esperar a que `unyx-postgres` y `unyx-backend`
estén `healthy` antes de seguir.

### 3.3 Seed inicial (roles, permisos, empresa base)

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T \
  -e NODE_ENV=development -e SEED_ADMIN_PASSWORD='<clave-fuerte>' \
  unyx-backend node dist/prisma/seed.js
```

Para cargar el catálogo demo (solo pruebas):

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec -T \
  unyx-backend node dist/scripts/seed-demo.js
```

### 3.4 Sincronización de inventario desde Contifico

El sync corre en el **VPS de Altosa** (Altosa es la dueña del token):

```bash
cd /ruta/altosa_infrastructure

# Revisar qué se actualizaría (no escribe)
bash scripts/contifico-sync.sh --dry-run --match-by-name

# Aplicar: actualiza productos existentes en Altosa
bash scripts/contifico-sync.sh --apply --match-by-name

# Reconciliación SOLO REPORTE: revisa SKUs que ya no vienen de Contifico.
bash scripts/contifico-sync.sh --dry-run --prune
```

- `--match-by-name` enlaza el catálogo heredado por nombre (primera vez).
- Sin `--create-missing` **no se importan** los productos de Contifico que no
  existan en Altosa. Para agregarlos, usa el buscador del panel de producto o la
  bandeja **Sincronizar externos**.
- Los productos importados nacen **inactivos y `PENDIENTE`**; el equipo los
  revisa y activa antes de publicarlos.
- No uses `--apply --prune` en cron: desactiva todo lo que no venga en la
  corrida de Contifico. La desactivación normal es desde el ERP.

Una sola vez, después de migrar, ejecuta el backfill de mapeos desde el ERP:

```bash
cd /opt/unyx-erp
docker compose --env-file .env.production -f docker-compose.prod.yml \
  exec -T unyx-backend node dist/scripts/backfill-altosa-mappings.js
```

El ETL legado (solo si no usas Contifico como fuente) sigue disponible:

```bash
docker compose --env-file .env.production -f docker-compose.prod.yml exec unyx-backend \
  node dist/scripts/etl-products.js --dry-run
```

### 3.5 Feed CSV para Meta (Commerce Manager)

El ERP publica el feed que debe consumir Meta. El CSV lo sigue generando Altosa
con la plantilla oficial; el ERP lo cachea en PostgreSQL y lo sirve protegido:

```text
https://<UNYX_DOMAIN>/api/integrations/meta/catalog.csv
```

- Auth: **HTTP Basic** con las credenciales que muestra
  **Ajustes → Integraciones → Meta Commerce**.
- La contraseña se genera y cifra en la BD; se puede rotar desde la UI.
- `scope=active` es el scope interno que usa el ERP: solo variantes activas de
  productos activos. La Graph API se usa para actualizaciones inmediatas de
  ítems existentes; la creación automática por API está desactivada con
  `META_API_CREATE_ENABLED=false`.
- El ERP mantiene la última versión válida y la sirve si Altosa falla
  temporalmente (`X-Feed-Stale: true`).
- El feed omite filas sin precio/imagen/link; `X-Feed-Rows` y `X-Feed-Skipped`
  quedan disponibles en la respuesta y en la UI.

Variables opcionales en el `.env.production` del ERP:

```env
META_FEED_ENCRYPTION_KEY=   # 32+ caracteres; si falta se deriva de JWT_REFRESH_SECRET
META_FEED_CACHE_TTL_SECONDS=900
```

Despliegue: `sudo bash deploy/deploy-prod.sh`. La migración
`20261113190000_meta_catalog_feed` se aplica al arrancar el backend. La
configuración se crea al abrir la UI o al recibir la primera petición.

En Commerce Manager: **Utiliza una URL**, pegar la URL, usuario/clave. Primero
**Actualiza tu lista de datos** para validar; después **Reemplaza tu lista de
datos** si quieres eliminar lo que no esté en el feed.

El feed interno de Altosa (`/feeds/meta-catalog.csv`) sigue existiendo para
diagnóstico y usa `META_FEED_USER`/`META_FEED_PASSWORD` o `x-api-key`; Meta debe
usar la URL del ERP.

### 3.6 Sincronización Contifico v2

La integración lista/busca/sincroniza con **API v2** porque v1 devuelve solo 784
productos (incompleto); v2 devuelve ~1.371 (1.367 únicos). v1 se usa solo para
categorías y lectura/actualización por ID.

- La primera búsqueda por **SKU/código de barra** en el selector puede tardar
  ~20 s porque v2 busca por nombre y se descarga el catálogo completo; luego
  queda cacheado 30 s.
- El sync descarga v2 en paralelo (~20 s).
- `--create-missing` crea en Altosa los productos de Contifico que faltan
  (inactivos); revisar siempre el dry-run antes.

CRUD de productos: Altosa es la fuente de verdad. Crear/editar/anular desde el
ERP intenta propagar a Meta/Contifico (best-effort). **No hay borrado
definitivo**: anular deja el ítem desactivado en los catálogos externos. El ERP
muestra Activos/Inactivos/Anulados en el toggle **Actividad**.

### 3.7 Verificación final

```bash
curl -s https://unyx-erp.example.com/api/v1/health
# → {"success":true,"data":{"status":"ok",...}}
```

Abrir en el navegador: `https://unyx-erp.example.com/ai/knowledge-base/products`.
Login inicial: `admin@unyx.erp` / `Admin123!` (cambiar la clave después).

---

## 4. Actualizaciones

### Script único de despliegue (usar siempre este)

Desde Windows, en la raíz del repo:

```powershell
.\scripts\deploy.ps1 prod -VpsHost <ERP_VPS_IP>     # producción (rama main)
.\scripts\deploy.ps1 test -VpsHost <TEST_VPS_IP>    # pruebas/dev (rama dev)
.\scripts\deploy.ps1 prod -VpsHost <ERP_VPS_IP> -DryRun   # solo valida y muestra el plan
```

| Ambiente | Rama | Compose | Entorno en el VPS | Integración Altosa |
|---|---|---|---|---|
| `prod` | `main` | `docker-compose.prod.yml` | `.env.production` | `ALTOSA_INTEGRATION_MODE=altosa` (fijo, HTTP a `altosa-api`) |
| `test` | `dev` | `docker-compose.test.yml` | `.env.deploy` | `ALTOSA_INTEGRATION_MODE=local` (BD propia; override en `.env.deploy`) |

- `prod` exige rama `main` y árbol git limpio (`-Force` para saltarlo).
- Tras el deploy verifica el modo dentro del contenedor y falla en prod si no es `altosa`.
- Banderas prod: `-Seed`, `-Demo`, `-NoBackup`, `-SkipBuild`. Banderas test: `-PublicUrl`, `-NoSeed`.
- Para no repetir la IP: `setx UNYX_PROD_HOST <ip>` y `setx UNYX_TEST_HOST <ip>`.
- Delega en `deploy/deploy-prod.sh` / `deploy/deploy-test.sh` (que siguen siendo
  los que corren en el VPS, p. ej. `auto-deploy.sh`).

### Alternativas (equivalentes)

```powershell
# Recomendado: sube el código y redespliega (idempotente)
cd "D:\Trabajo\Unyx Solutions\Develop\unyx_erp"
.\deploy\deploy-prod.ps1 -VpsHost <ERP_VPS_IP>
```

O en el VPS:

```bash
cd /opt/unyx-erp
./deploy/deploy-prod.sh
```

El script crea un backup previo, reconstruye, levanta y espera healthchecks.
Para forzar sin backup: `--no-backup`; sin build: `--skip-build`.

---

## 5. Backups

```bash
cd /opt/unyx-erp
chmod +x deploy/*.sh

# Manual (lee .env.production automáticamente)
./deploy/backup.sh /backups

# Cron diario a las 3 AM (crontab -e)
0 3 * * * cd /opt/unyx-erp && ./deploy/backup.sh /backups >> /var/log/unyx-backup.log 2>&1
```

Restaurar: `./deploy/restore.sh /backups/unyx_YYYYMMDD_HHMMSS.sql` (pide confirmación).

Los backups quedan en `/backups` con retención automática de 30 días.
Para copiarlos fuera del VPS: `pscp -i clave.ppk usuario@IP:/backups/unyx_*.sql .\backups\`.

---

## 5.1 Facturación recurrente (1C.2)

El ciclo genera facturas de suscripción vencidas y ejecuta dunning. Programar
diario en el host:

```bash
# crontab -e
0 6 * * * cd /opt/unyx-erp && docker compose -f docker-compose.prod.yml exec -T unyx-backend node dist/scripts/billing-run.js >> /var/log/unyx-billing.log 2>&1
```

Variables relevantes en `.env.production`:

- `BILLING_DUE_DAYS` (default 7) y `BILLING_REMINDER_DAYS` (default 3).
- `BILLING_SUSPEND_AFTER_DAYS=0` deja la suspensión automática apagada.
- `BILLING_WEBHOOK_SECRET` habilita
  `POST /api/v1/billing/webhooks/:provider` (HMAC `x-unyx-signature`). Sin este
  secreto el webhook responde 503.
- No hay pasarela real conectada todavía (Fase 1C.3); el webhook permite
  conciliar pagos desde n8n o el proveedor que se elija.

---

## 6. Troubleshooting

| Síntoma | Causa probable | Solución |
|---|---|---|
| `unyx-backend` no pasa de `starting` y el log dice `Can't reach database server` | Postgres aún no está healthy | `docker compose ... ps` y esperar/verificar `pg_isready` |
| Error 502/504 en el dominio | Traefik no encuentra el router | Verificar que la red `traefik-public` existe, el contenedor está en ella y los labels usan el dominio correcto: `docker inspect unyx-erp_backend_1` / `docker logs traefik` |
| El navegador llama a `http://localhost:4001` en producción | La imagen del frontend se construyó con el `NEXT_PUBLIC_API_URL` de desarrollo | Reconstruir el frontend con el build-arg correcto (`docker compose ... build frontend --no-cache`) |
| ETL falla con "No se pudo leer la tabla plana productos" | `DATABASE_URL_ALTOSA` mal configurada o sin conectividad al VPS de Altosa | Probar: `docker compose ... exec unyx-backend node -e "console.log(process.env.DATABASE_URL_ALTOSA)"` y validar VPN/túnel/whitelist |
| Altosa responde `401` | `ALTOSA_API_KEY` no coincide entre ERP y `altosa_infrastructure/.env` | Copiar la misma key en ambos `.env` y reiniciar el backend del ERP |
| La búsqueda dice "La integración con Contifico no está configurada" | Falta `CONTIFICO_API_KEY` en el `.env` de **Altosa** o no se reinició `altosa-api` | Completar el `.env` de Altosa, `sudo bash update.sh --api-only` y revisar `scripts/healthcheck.sh` |
| La búsqueda de Contifico no devuelve nada | URL/API key incorrecta en Altosa o estás en v2 | Verificar `CONTIFICO_API_URL=.../api/v1` en Altosa; v2 devuelve otro formato e ignora `filtro` |
| El sync no actualiza Altosa | `ALTOSA_API_URL`/`ALTOSA_API_KEY` no coincide entre ERP y Altosa | Probar `curl -fsS "$ALTOSA_API_URL/health"` y revisar logs de ambos backends |
| La imagen subida no aparece en Contifico | `imagen` es read-only en la API de Contifico | Es esperado; la imagen queda en Altosa/local. Súbela en Contifico si debe estar también allí |
| Migraciones no aplicadas | El contenedor arrancó antes de que Postgres estuviera listo | `docker compose ... run --rm unyx-backend ./node_modules/.bin/prisma migrate deploy` |
| Certificado TLS no emitido | DNS no apunta al VPS o certresolver distinto | `dig unyx-erp.example.com` y revisar `docker logs traefik \| grep letsencrypt` |

---

## 7. Desarrollo local (resumen)

```powershell
docker compose up -d postgres          # solo la DB local (puerto 5435)
pnpm db:migrate                        # primera vez
pnpm db:seed                           # roles/permisos/empresa demo
pnpm --filter backend seed:demo        # 8 productos demo con variantes
pnpm dev                               # backend 4001 + frontend 3000
```

- ETL local: `pnpm --filter backend etl:products` (usa `DATABASE_URL_ALTOSA`; en
  local apunta a la misma DB con la tabla staging que crea
  `backend/scripts/sql/local-staging-productos.sql`).
- Compose completo local: `docker compose up -d --build` (frontend 3000, backend 4001,
  postgres 5435).

---

## 8. Modelo de datos (resumen)

- `kb_products`: producto padre (nombre, SKU, línea, categoría, descripción comercial,
  keywords, validación, sincronización, soft delete).
- `kb_product_variants`: variantes (SKU propio, color + hex, precio, stock, orden,
  `especificaciones` JSON con los campos técnicos importados de Altosa).
- `productos` (en la base de Altosa): tabla plana de origen, SOLO lectura.
- Validación: `APROBADO | PENDIENTE | REQUIERE_CORRECCION | SIN_PRECIO`.
- Precio del listado = precio mínimo de las variantes activas ("Desde $X" si hay más
  de una variante).
