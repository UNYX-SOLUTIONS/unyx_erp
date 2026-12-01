# Fase 1 — Identidad, workspaces y membresías (estado)

> **Estado:** Fase 1A, 1B.1 y 1B.2 implementadas el 2026-12-01. Fase 1B.3
> (invitaciones/workspaces de usuarios existentes) y Fase 1C (consola de
> plataforma) quedan pendientes.
>
> Objetivo de Fase 1: `User` global + `Membership` por workspace +
> `PlatformAdmin`, con permisos por workspace, cambio de espacio de trabajo y
> aislamiento por tenant. Ver contexto en [`saas-fase-0.md`](./saas-fase-0.md).

## 1. Implementado (Fase 1A)

### Base de datos

Migración: `20261201160000_memberships_platform`.

- `Company` agrega `status` (`TRIAL/ACTIVE/SUSPENDED/CANCELLED`),
  `trialEndsAt`, `settings` y `country`.
- `Membership` (`userId`, `companyId`, `roleId`, `isOwner`, `status`,
  `invitedById`, `joinedAt`) con unique `[userId, companyId]`.
- `PlatformAdmin` (`level`: OWNER/ADMIN/SUPPORT/BILLING), backfill desde
  `User.isSuperAdmin`.
- `TenantIntegration` (`provider`, `mode`, `config`, `secretRef`); los tenants
  existentes quedaron marcados como `ALTOSA / EXTERNAL_DEDICATED`.
- `PlatformAuditLog` para el plano de plataforma.
- `Session` agrega `companyId` y `membershipId` activos.
- `Invitation` agrega `roleId` (se sigue manteniendo `role` legado).
- Se conservan `User.companyId`, `User.role`, `UserRole` e `isSuperAdmin`
  como legado durante la transición.

### Autenticación

- Login/refresh/me resuelven una **membership activa** y devuelven
  `memberships[]` + `activeMembershipId`.
- JWT incluye `companyId`, `membershipId`, `role`, `isOwner`, `isSuperAdmin`.
- `POST /api/v1/auth/switch-company` valida la membership y rota la sesión.
- Permisos RBAC se calculan por **membership**, no por todos los roles del
  usuario. Los tokens antiguos sin `membershipId` usan el fallback legado
  filtrado por la empresa activa.
- **Se eliminó el bypass de `isSuperAdmin`** en RBAC/company scope. Un
  superadmin debe tener membership y permisos en el workspace; la impersonación
  de plataforma será explícita y auditada en Fase 1C.
- Registro crea empresa `TRIAL`, usuario, roles, membership owner y mantiene
  `User.companyId/role` por compatibilidad.
- Invitaciones guardan `roleId` además del `role` legado. El flujo de invitar a
  un email que ya tiene cuenta queda pendiente (ver Fase 1B).
- `GET /api/v1/users` lista memberships activas de la empresa, no usuarios por
  `companyId` global.

### Frontend

- Store de auth incorpora `memberships` y `activeMembershipId`.
- `CompanySwitcher` del sidebar lista espacios de trabajo y permite cambiarlos.
- `UserMenu` muestra el rol activo (`Owner`/rol del workspace) y permite cambiar
  de espacio desde un submenú.
- Login, registro, aceptar invitación, refresh y cliente HTTP propagan
  memberships.

### Scripts

- `pnpm prisma:deploy`: aplica la migración.
- `pnpm backfill:memberships`: idempotente. Siembra roles faltantes, crea
  memberships desde `User.companyId/UserRole`, backfillea platform admins y
  TenantIntegration Altosa.
- El login tiene un fallback lazy: si un usuario no tiene membership para su
  empresa legada, se crea al iniciar sesión.

### Fase 1B.1 — tenant keys en tablas hijas

Migración `20261201190000_tenant_keys_children`. Se agregó `companyId` +
índice + FK a `companies` en:

`ProductVariant`, `Stock`, `StockMovement`, `PurchaseOrderItem`,
`GoodsReceipt`, `SaleItem`, `Payment`, `Invoice`, `JournalLine`, `Position`,
`Attendance`, `Payroll` y `KbProductVariant`.

- Backfill desde el padre (`Product`, `PurchaseOrder`, `Sale`, `JournalEntry`,
  `Department`, `Employee`, `KbProduct`).
- `KbProductVariant.sku` pasó de único global a único por empresa
  (`@@unique([companyId, sku])`); el SKU puede repetirse entre tenants.
- Servicios de productos/ETL/seed actualizados para escribir `companyId`.
- `MetaCatalogFeed` se mantiene fuera de esta fase: es el feed global del
  tenant Altosa hasta la Fase 2 (catálogo nativo por tenant).
- El módulo de pedidos ya usa `companyId` en `Order`, `OrderItem` y
  `OrderStatusHistory`; detalle funcional en [`orders.md`](./orders.md).

### Fase 1B.2 — RLS + roles DB

Migración `20261201210000_enable_rls`:

- Crea el rol `unyx_app` (sin password; se configura con
  `pnpm rls:setup-role`) y le otorga DML/sequences, sin DDL.
- Activa `ENABLE + FORCE ROW LEVEL SECURITY` y una política
  `tenant_isolation` por `companyId` en las tablas de negocio.
- Las tablas de identidad/auth (`companies`, `users`, `memberships`, `roles`,
  `permissions`, `sessions`, `invitations`) quedan fuera de RLS para permitir
  login/refresh/switch sin tenant activo.
- `AuditLog` y `MetaCatalogFeed` quedan fuera de RLS en esta fase por ser
  transversales/legacy.

Runtime:

- `backend/src/tenant/tenant-context.ts` usa `AsyncLocalStorage`.
- `backend/src/config/database.ts` expone un proxy Prisma que, dentro de un
  request tenant, usa la transacción con `SET LOCAL app.company_id`.
- `backend/src/middlewares/tenant-context-middleware.ts` abre una transacción
  por request autenticado de negocio, fija el tenant, espera la respuesta y
  **confirma antes de enviar** (o revierte si el status es 4xx/5xx).
- `DATABASE_URL_APP` define el rol de app. En producción es obligatoria; sin
  ella el backend no arranca (`RLS_ALLOW_OWNER=true` es solo para tests).
- Los scripts/seed/ETL siguen usando `DATABASE_URL` (owner) y no están sujetos
  a RLS.

Notas:

- El request transaction se mantiene abierto durante llamadas externas
  (Altosa). Es correcto pero consume conexión; en Fase 3 conviene acotar la
  transacción a las operaciones DB.
- Las tablas de auth no tienen RLS; requieren un diseño de lookup
  security-definer si se quiere RLS también en login/identidad.

## 2. Comportamiento resultante

- Un usuario puede pertenecer a varias empresas.
- El `companyId` activo siempre viene del JWT/sesión, nunca del body/query.
- Cambiar de workspace emite tokens nuevos y refresca el estado del frontend.
- Los permisos cambian según la membership activa (por ejemplo, Viewer no puede
  `orders.create` aunque en otro workspace sea Admin).
- Un usuario con `isSuperAdmin=true` ya no evade permisos de tenant.
- Los usuarios existentes conservan su empresa/rol legado hasta que se les
  asigne otra membership.

## 3. Pendiente

### Fase 1B.3 — Membresías y workspaces

- Invitar/aceptar usuarios existentes en un segundo workspace desde la UI.
- Endpoint/UI para crear un workspace nuevo desde una cuenta existente.
- Ajustes de roles personalizados/multi-rol si el negocio lo requiere.

### Fase 1C — Plataforma

- Guard y consola `PlatformAdmin` (empresas, planes, soporte).
- Impersonación auditada y separada del permiso de tenant.
- Billing/planes y límites por workspace.

### Fase 2 — Dominio y Altosa

- Catálogo/inventario/pedidos nativos del ERP para todos los tenants.
- Routing del catálogo: Altosa solo para el tenant legado; nuevos tenants usan
  el core.
- Integraciones por tenant (Kommo/Contifico/Meta/n8n) con secretos cifrados.
- Migración opcional del catálogo del tenant Altosa.

## 4. Despliegue de Fase 1

### Local

1. Levantar PostgreSQL.
2. `pnpm prisma:deploy`.
3. `pnpm backfill:memberships`.
4. Opcional para probar RLS real:
   - Definir `APP_DB_PASSWORD` (16+ caracteres) y `DATABASE_URL_APP` con el
     usuario `unyx_app`.
   - `APP_DB_PASSWORD=... pnpm rls:setup-role`.
5. `pnpm dev`.
6. Verificar login, `GET /auth/me`, selector de workspace y permisos.

> La base local `localhost:5435/unyx_erp` estaba detenida al cerrar esta fase;
> por eso las migraciones no se aplicaron localmente. Al levantarla, ejecutar
> los pasos 2 y 3 y, si se quiere RLS, el paso 4.

### Producción

1. Agregar a `.env.production`:
   `DATABASE_URL_APP` (usuario `unyx_app`) y `APP_DB_PASSWORD` (mismo password,
   16+ caracteres; URL-encode el password en la URL si aplica).
2. `sudo bash deploy/deploy-prod.sh`.
   - El script exige ambas variables.
   - Levanta PostgreSQL, aplica migraciones en un contenedor one-off, ejecuta
     `setup-rls-role` y recién después recrea backend/frontend.
3. El backend arranca con `DATABASE_URL_APP`; si falta, falla a propósito.
4. Verificar login, reportes/operaciones y que el rol `unyx_app` no tenga
   `BYPASSRLS`.

## 5. Verificación realizada

- 12 migraciones aplicadas sobre PostgreSQL 17 desechable; `No difference
  detected`.
- Backfill de memberships probado sobre usuarios/roles existentes.
- Creación lazy de membership al iniciar sesión.
- Login con dos workspaces; switch entre ambos.
- Viewer en workspace secundario: `orders.read` permitido, `orders.create` 403.
- Admin/Owner en workspace primario: permisos completos.
- Refresh de sesión conserva el workspace activo.
- Registro crea empresa, owner membership y permisos completos.
- 1B.1: misma variante SKU creada en dos empresas; cada tenant ve solo la suya.
- 1B.2: con rol `unyx_app` y RLS, sin contexto → 0 filas; con
  `app.company_id` → solo filas del tenant.
- API con RLS: tenant A solo ve su producto; producto de B → 404; error 400
  revierte; invitación (write) confirma antes de responder.
- `pnpm type-check`, `pnpm lint` y `pnpm build` del backend y frontend.
