# Fase 1 — Identidad, workspaces y membresías (estado)

> **Estado:** Fase 1A, 1B.1, 1B.2, 1B.3, 1C y 1C.1 (límites + facturación
> manual) implementadas el 2026-12-01. Queda pendiente la pasarela de pagos
> (Fase 1C.2).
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

### Fase 1B.3 — Membresías y workspaces de usuarios existentes

Sin migración nueva: usa el modelo `User`/`Membership`/`Invitation` existente.

Invitaciones:

- `POST /api/v1/invitations` ahora acepta emails de cuentas existentes. Bloquea
  auto-invitaciones (`INVITATION_SELF`), miembros activos del mismo workspace
  (`INVITATION_ALREADY_MEMBER`) y cuentas inactivas/eliminadas.
- `GET /api/v1/auth/invitation/:token` devuelve `accountExists` para que la UI
  elija entre login o creación de cuenta.
- `POST /api/v1/auth/accept-invitation` usa autenticación opcional:
  - Sin sesión y cuenta nueva: mantiene el flujo actual (Nombre/Apellido/
    contraseña) y crea el usuario.
  - Sin sesión y cuenta existente: responde `AUTH_LOGIN_REQUIRED`; el frontend
    envía al login con `?next=/invite/<token>`.
  - Con sesión: exige que el email autenticado coincida con el de la
    invitación (`AUTH_INVITATION_EMAIL_MISMATCH` si no) y crea o reactiva la
    membership sin duplicar `User`; luego emite una sesión con ese workspace
    como activo. La invitación se elimina al aceptar.
- El enlace del correo se mantiene en
  `${APP_PUBLIC_URL}/register?invite=<token>` por compatibilidad de despliegue;
  `/invite/<token>` es la página de aceptación con sesión iniciada.

Creación de workspace:

- `POST /api/v1/auth/workspaces` (JWT) crea `Company` en `TRIAL`, siembra roles,
  crea la membership owner del usuario actual y emite tokens para el nuevo
  workspace; registra `workspace.create` en auditoría. No modifica
  `User.companyId/role` legados.

Frontend:

- Página pública `/invite/[token]` para usuarios nuevos y existentes: valida la
  invitación, detecta si hay sesión, permite unirse si el email coincide y
  ofrece login/cambio de cuenta si no.
- Login acepta `?next=` (ruta interna) para volver a la invitación tras
  iniciar sesión.
- `CompanySwitcher` agrega **Crear espacio de trabajo** con diálogo de nombre;
  al crearlo, el frontend cambia de workspace y limpia la caché de queries.
- El flujo `/register?invite=<token>` se conserva para cuentas nuevas; si el
  email ya existe, muestra el CTA de login.

### Fase 1C — Consola de plataforma, planes e impersonación

Migración `20261201223000_platform_console`:

- Nueva tabla `plans` (`code`, `name`, `description`, `priceMonthly`,
  `currency`, `limits` JSON, `isActive`) con seed `STARTER`, `PRO` y
  `ENTERPRISE`; las empresas existentes quedaron en `ENTERPRISE` para no
  limitar operaciones ya en curso. Los workspaces nuevos se crean en
  `STARTER`.
- `Company.planId` + relación `Plan` (`ON DELETE SET NULL`).
- `Session.impersonatedById` e `impersonationReadOnly` para sesiones de
  impersonación refrescables y auditables.

Backend:

- Guard `requirePlatformAdmin(levels)` consulta `PlatformAdmin` por `userId`;
  no usa `isSuperAdmin` ni permisos de tenant.
- Rutas `/api/v1/platform/*` no abren transacción tenant y no heredan
  `companyId`/RBAC del workspace.
- Consola: `GET/PATCH /platform/companies`, `GET /platform/companies/:id`,
  `GET/POST/PATCH /platform/plans`, `GET /platform/audit`.
- `POST /platform/companies/:id/impersonate` (OWNER/ADMIN/SUPPORT) crea una
  sesión de impersonación **solo lectura** para un owner o miembro indicado.
  Emite un access token con `impersonatedById`, guarda la sesión, usa una cookie
  separada (`unyx_impersonation_token`, path `/api/v1`) y audita
  `platform.impersonation.start`.
- `POST /platform/impersonation/end` revoca las sesiones de impersonación
  activas, limpia la cookie y audita `platform.impersonation.end`. La sesión
  normal del `PlatformAdmin` se conserva; el frontend la restaura con
  `/auth/refresh`.
- El middleware `impersonationGuard` bloquea cualquier escritura con token de
  impersonación, excepto `/auth/refresh` y `/platform/impersonation/end`.
- Empresas `SUSPENDED/CANCELLED` ya no resuelven memberships para login,
  refresh, switch ni invitaciones. Cambiar a esos estados revoca las sesiones
  de la empresa.
- Los límites de plan son metadata (`limits.maxUsers`, `maxWarehouses`,
  `maxMonthlyOrders`); su enforcement y la pasarela de pago quedan para 1C.1.

Frontend:

- Consola `/platform`: empresas con filtros y paginación, detalle con estado,
  plan, miembros, auditoría e inicio de impersonación.
- `/platform/plans` permite crear planes y activar/desactivar; `/platform/audit`
  lista eventos de plataforma con filtros.
- `UserMenu` muestra **Consola de plataforma** solo para `PlatformAdmin`.
- Banner fijo durante impersonación con opción de finalizar; se ocultan logout y
  creación de workspaces para evitar escrituras.
- `/operations/settings/billing` muestra plan, precio, fin de prueba, estado y
  límites del workspace, con CTA a ventas.

### Fase 1C.1 — Límites de plan y facturación manual

Migración `20261201233000_billing_invoices`:

- `Company.invoiceSequence` para numeración por workspace.
- `PlatformInvoice` (`number`, `status`, `currency`, `amount`, `taxAmount`,
  `total`, periodo, vencimiento, pago, notas, `createdByUserId`) con
  `companyId` y `planId`.
- La factura vive fuera de RLS como dato de plataforma; los endpoints tenant
  filtran explícitamente por `companyId` del JWT.

Límites:

- `backend/src/modules/billing/plan-limits.ts` lee `Company.plan.limits` y aplica
  `maxUsers` y `maxMonthlyOrders`; los límites ausentes/null son ilimitados.
- Invitación: cuenta memberships activas + invitaciones pendientes (excluyendo
  el mismo email) + 1. Si excede `maxUsers` responde `PLAN_LIMIT_USERS`.
- Aceptación: si la membership no estaba activa, exige un asiento libre; si ya
  estaba activa no consume otro. Responde `PLAN_LIMIT_USERS`.
- Pedidos: al crear un pedido se cuentan los pedidos del mes UTC; si alcanza
  `maxMonthlyOrders` responde `PLAN_LIMIT_ORDERS` y la transacción revierte.
- Los chequeos usan `pg_advisory_xact_lock(hashtext(companyId))` para evitar
  sobrecupo por concurrencia. `maxWarehouses` queda listo en el plan, pero aún
  no hay endpoint de creación de bodegas que lo aplique.

Facturación manual:

- `GET/POST /api/v1/platform/companies/:id/invoices` (listar/emitir) y
  `PATCH /api/v1/platform/invoices/:id` (estado, pago, notas). Solo
  OWNER/ADMIN/BILLING de plataforma.
- La emisión toma el precio del plan si no se envía monto; calcula `total` con
  redondeo a 2 decimales, genera número
  `INV-<slug>-<secuencia>-<companyId8>` y audita
  `platform.invoice.create/update`.
- `GET /api/v1/billing/invoices` (OWNER del tenant) lista las facturas del
  workspace; la página `/operations/settings/billing` muestra plan, límites y
  facturas, y oculta el acceso a roles distintos de Owner.
- El cobro se registra manualmente (OPEN/PAID/VOID/OVERDUE). La pasarela de
  pagos, conciliación automática y dunning quedan para 1C.2.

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

### Fase 1C.2 — Pasarela de pagos

- Pasarela de pagos, conciliación automática, cobros recurrentes y dunning.
- Enforcement de `maxWarehouses` cuando exista el endpoint de creación.
- Auditoría de accesos a datos de tenant durante impersonación si el negocio lo
  requiere (hoy se auditan inicio/fin, no cada lectura).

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

- Migraciones de Fase 1A/1B aplicadas sobre PostgreSQL 17 desechable; `No
  difference detected`. Las migraciones de 1C y 1C.1 quedan pendientes de
  aplicar en local.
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
- 1B.3: pendiente prueba manual integrada con dos cuentas reales (aceptar
  invitación existente, crear workspace y verificar aislamiento entre ambos);
  la compilación y el tipado están validados.
- 1C: `pnpm type-check`, `pnpm lint` y `pnpm build` validados. Pendiente aplicar
  la migración `20261201223000_platform_console` y probar en local el flujo
  completo de consola, suspensión e impersonación con un `PlatformAdmin` real.
- 1C.1: compilación/tipado validados. Pendiente aplicar
  `20261201233000_billing_invoices` y probar límites concurrentes, facturación
  manual y acceso Owner a `/billing/invoices`.
