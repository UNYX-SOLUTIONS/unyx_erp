# Autenticación y autorización multi-tenant (ERP Unyx)

> **Estado: 2026-12-03 (Fases 1A/1C.2).** Vive **solo** en la base PostgreSQL
> del ERP (`unyx-postgres`). No toca la base de Altosa ni el catálogo del
> cliente.
>
> Modelo anterior (`User.companyId` como única empresa) queda como legado de
> transición. Contexto y fases: [`saas-fase-0.md`](./saas-fase-0.md) y
> [`saas-fase-1.md`](./saas-fase-1.md).

## 1. Modelo actual

```text
Company (workspace/tenant)
  id, name, slug @unique, status, trialEndsAt, settings, country, planId
  └── Membership[]
  └── Invitation[]
  └── Role[]
  └── Plan?

Plan
  id, code @unique, name, description, priceMonthly, currency, limits, isActive

PlatformInvoice
  id, companyId, planId?, number @unique, status, amount, taxAmount, total
  periodStart, periodEnd, dueAt, paidAt, notes, createdByUserId
  dunningStage, lastReminderAt, nextRetryAt

CompanySubscription
  companyId @unique, status, currentPeriodStart/End, trialEndsAt
  cancelAtPeriodEnd, canceledAt, provider, externalCustomerId/SubscriptionId
  dunningStage, lastPaymentAt, graceUntil

BillingPayment
  companyId, invoiceId?, provider, externalId, status, amount, currency, paidAt

BillingWebhookEvent
  provider + eventId @unique, type, payload, processedAt, error

User (identidad global)
  id, email @unique, username @unique, passwordHash
  firstName, lastName, role* (legacy), companyId* (legacy)
  isSuperAdmin* (legacy), isActive, emailVerified
  └── Membership[]
  └── Session[]
  └── PlatformAdmin?

Membership
  id, userId, companyId, roleId, isOwner, status, invitedById, joinedAt
  @@unique([userId, companyId])

Role / Permission / RolePermission
  Rol RBAC por empresa; Permission es catálogo global.

PlatformAdmin
  id, userId @unique, level (OWNER|ADMIN|SUPPORT|BILLING), isActive

Session
  id, userId, companyId, membershipId, refreshToken hash, expiresAt, revokedAt
  impersonatedById?, impersonationReadOnly

Invitation
  id, companyId, email, role (legacy), roleId, token, expiresAt
  @@unique([companyId, email])
```

Notas:

- `User` es global; un usuario puede pertenecer a varias empresas mediante
  `Membership`.
- `Membership.roleId` es el rol RBAC de ese workspace; `isOwner` separa
  ownership de permisos operativos.
- `User.companyId`, `User.role` y `UserRole` se conservan como legado durante la
  transición; el runtime autoriza por membership.
- `isSuperAdmin` se conserva por compatibilidad, pero **ya no omite RBAC ni
  company scope**. `PlatformAdmin` no hereda permisos de tenant; para ver datos
  de un workspace debe iniciar una impersonación explícita y auditada.
- `Company.slug` es único global; se genera desde el nombre si no se envía.
- `User.email` global permite varias memberships; ya no está limitado a una
  empresa.

## 2. JWT y sesión

Access token (15 min en memoria del frontend):

```json
{
  "sub": "userId",
  "companyId": "activeCompanyId",
  "membershipId": "membershipId",
  "branchId": null,
  "role": "OWNER|ADMIN|MEMBER",
  "isOwner": true,
  "isSuperAdmin": false,
  "impersonatedById": null,
  "impersonationReadOnly": false
}
```

- `companyId` y `membershipId` corresponden al workspace activo.
- Los permisos **no** viajan en el JWT; se resuelven por membership en el
  backend con caché corta.
- Refresh token en cookie `httpOnly` (`unyx_refresh_token`, path
  `/api/v1/auth`). La sesión guarda `companyId`/`membershipId`; refresh valida
  que la membership siga activa.
- `POST /api/v1/auth/switch-company` verifica la membership, revoca la sesión
  actual y emite tokens nuevos para el workspace elegido.
- UI: `CompanySwitcher` del sidebar y el menú de usuario listan `memberships` y
  permiten cambiar de workspace. El menú muestra **Consola de plataforma** si el
  usuario tiene `PlatformAdmin`.
- Impersonación: cookie separada `unyx_impersonation_token` (path `/api/v1`).
  `/auth/refresh` la prioriza sobre la cookie normal; si la sesión de
  impersonación ya no es válida, limpia la cookie y vuelve a la sesión normal del
  `PlatformAdmin`.
- Nunca se acepta `companyId` desde body/query; siempre del token.

## 3. Flujos

### Registro

`POST /api/v1/auth/register` crea, en una transacción:

1. `Company` (`TRIAL`, trialEndsAt 14 días).
2. `User` global (`OWNER` legado).
3. Roles RBAC de la empresa (`seedCompanyRoles`).
4. `Membership` owner con rol Admin.
5. `UserRole` legado para compatibilidad.

### Login

`POST /api/v1/auth/login`:

- Un usuario con una membership activa entra directo.
- Un usuario con varias recibe `memberships[]` y `activeMembershipId`; el
  frontend puede cambiar con el selector de workspace.
- La empresa debe estar activa y la membership `ACTIVE`.

### Refresh / logout

- `POST /api/v1/auth/refresh` rota la sesión y conserva el workspace activo.
- Sesiones antiguas sin `membershipId` resuelven la membership primaria del
  usuario (lazy) y emiten tokens nuevos.
- `POST /api/v1/auth/logout` revoca la sesión.

### Invitaciones

- `POST /api/v1/invitations` crea una invitación con `role` legado y `roleId`.
  Acepta emails de cuentas existentes; bloquea auto-invitación, miembros activos
  del workspace y cuentas inactivas.
- `GET /api/v1/auth/invitation/:token` devuelve `accountExists` además de
  empresa, email, rol y expiración.
- `POST /api/v1/auth/accept-invitation` (autenticación opcional):
  - Cuenta nueva: requiere nombre, apellido y contraseña; crea `User` +
    membership.
  - Cuenta existente: exige sesión iniciada con el mismo email de la
    invitación; crea o reactiva la membership sin duplicar `User` y emite una
    sesión con ese workspace activo. Sin sesión responde `AUTH_LOGIN_REQUIRED`.
- Los links de correo siguen usando `/register?invite=<token>` (compatibilidad
  de despliegue); `/invite/<token>` atiende la aceptación con sesión y el
  retorno del login para cuentas existentes.
- La aceptación elimina la invitación (no se conserva `acceptedAt`).

### Crear espacio de trabajo

- `POST /api/v1/auth/workspaces` (JWT) crea `Company` en `TRIAL`, siembra los
  roles RBAC y crea la membership owner del usuario. Devuelve una sesión nueva
  con el workspace creado como activo y audita `workspace.create`.
- No modifica `User.companyId`/`User.role` legados; el workspace nuevo se
  resuelve por `Membership`.
- UI: **Crear espacio de trabajo** en el `CompanySwitcher`; el frontend limpia
  la caché de queries y navega al dashboard del nuevo workspace.

### Plataforma, planes e impersonación

- `requirePlatformAdmin(levels)` consulta `PlatformAdmin` por `userId` en cada
  request; no usa `isSuperAdmin` ni RBAC de tenant.
- `/api/v1/platform/*` no se ejecuta dentro de la transacción tenant y no
  hereda `companyId` ni permisos del workspace.
- `GET/PATCH /platform/companies`, `GET /platform/companies/:id`,
  `GET/POST/PATCH /platform/plans` y `GET /platform/audit` forman la consola.
- `POST /platform/companies/:id/impersonate` (OWNER/ADMIN/SUPPORT) elige un
  owner o un `userId` con membership activa y emite una sesión **solo lectura**.
  El token lleva `impersonatedById` y la sesión guarda
  `impersonationReadOnly=true`.
- `impersonationGuard` bloquea escrituras con ese token; solo permite
  `/auth/refresh` y `/platform/impersonation/end`.
- `POST /platform/impersonation/end` revoca las sesiones de impersonación,
  limpia la cookie y audita el fin. La sesión normal del admin se conserva.
- Empresas `SUSPENDED/CANCELLED` no resuelven memberships para login, refresh,
  switch ni invitaciones; al suspender/cancelar se revocan sus sesiones.
- Los planes aplican `maxUsers` (invitación/aceptación) y
  `maxMonthlyOrders` (creación de pedidos) con advisory lock por empresa.
  `maxWarehouses` queda definido a la espera del endpoint de bodegas.
- Facturación: la consola emite facturas de suscripción manuales
  (`PlatformInvoice`) y el Owner del tenant las consulta en
  `/api/v1/billing/invoices`.
- Suscripciones (1C.2): `CompanySubscription` gobierna periodo/estado; el Owner
  puede cancelar/reactivar renovación. `pnpm billing:run` o
  `POST /platform/billing/run` generan facturas recurrentes y ejecutan dunning.
- Webhook (1C.2): `POST /api/v1/billing/webhooks/:provider` valida HMAC
  (`BILLING_WEBHOOK_SECRET`) e idempotencia por `provider + eventId`; concilia
  pagos por número/ID de factura. El proveedor real se conecta en 1C.3.

### Permisos

- `requirePermission('orders.read')` consulta los permisos de la **membership
  activa**, no de todos los roles del usuario.
- Tokens antiguos sin `membershipId` usan el fallback legado filtrado por la
  empresa activa.
- `requireRole` usa el rol derivado del workspace; `isSuperAdmin` no bypassa.

## 4. RLS y rol de aplicación

- Tablas de negocio con `companyId`: `ENABLE + FORCE ROW LEVEL SECURITY` y
  política `tenant_isolation` (`companyId = current_setting('app.company_id',
  true)`).
- `tenant-context-middleware` abre una transacción por request autenticado de
  negocio, ejecuta `SET LOCAL app.company_id`, y confirma antes de enviar la
  respuesta. Si el status es 4xx/5xx, revierte.
- El runtime usa `DATABASE_URL_APP` (usuario `unyx_app`). Sin esa variable en
  producción el backend falla a propósito.
- `DATABASE_URL` (owner) se usa para Prisma Migrate, seed, ETL y scripts.
- `APP_DB_PASSWORD` + `pnpm rls:setup-role` configuran el password del rol de
  aplicación.
- Tablas de identidad/auth (`companies`, `users`, `memberships`, `roles`,
  `permissions`, `sessions`, `invitations`) **no** tienen RLS para permitir
  login/refresh/switch. Su aislamiento es de aplicación hasta diseñar un lookup
  security-definer.
- `AuditLog` y `MetaCatalogFeed` quedan fuera de RLS en esta fase.

## 5. Endpoints

- `POST /api/v1/auth/register`
- `POST /api/v1/auth/login`
- `POST /api/v1/auth/refresh`
- `POST /api/v1/auth/logout`
- `POST /api/v1/auth/switch-company`
- `POST /api/v1/auth/workspaces`
- `GET /api/v1/auth/me`
- `GET /api/v1/users`
- `GET/POST/DELETE /api/v1/invitations`
- `GET /api/v1/auth/invitation/:token`
- `POST /api/v1/auth/accept-invitation`
- `GET/PATCH /api/v1/platform/companies`
- `GET /api/v1/platform/companies/:id`
- `POST /api/v1/platform/companies/:id/impersonate`
- `POST /api/v1/platform/impersonation/end`
- `GET/POST/PATCH /api/v1/platform/plans`
- `GET /api/v1/platform/audit`
- `GET/POST /api/v1/platform/companies/:id/invoices`
- `PATCH /api/v1/platform/invoices/:id`
- `GET /api/v1/billing/invoices` (Owner del tenant)
- `GET/PATCH /api/v1/billing/subscription` (Owner del tenant)
- `GET/PATCH /api/v1/platform/companies/:id/subscription`
- `POST /api/v1/platform/billing/run`
- `POST /api/v1/billing/webhooks/:provider` (público, HMAC)

## 6. Migraciones y operación

- `20261109213000_multi_tenant_auth`: base de Company/User/Role/Invitation.
- `20261201160000_memberships_platform`: Membership, PlatformAdmin,
  TenantIntegration, PlatformAuditLog, sesiones/invitaciones.
- `20261201190000_tenant_keys_children`: `companyId` en tablas hijas.
- `20261201210000_enable_rls`: RLS, rol `unyx_app`, políticas.
- `20261201223000_platform_console`: planes, `Company.planId` y campos de
  impersonación en `Session`.
- `20261201233000_billing_invoices`: `Company.invoiceSequence` y
  `PlatformInvoice` para facturación SaaS manual.
- `20261203190000_billing_subscriptions`: suscripciones, pagos, eventos webhook
  y campos de dunning.
- Backfill: `pnpm backfill:memberships` (idempotente).
- RLS local: definir `APP_DB_PASSWORD`/`DATABASE_URL_APP` y ejecutar
  `pnpm rls:setup-role` después de migrar.
- Producción: `.env.production` requiere `DATABASE_URL_APP` y
  `APP_DB_PASSWORD`; `deploy-prod.sh` aplica migraciones y configura el rol
  antes de arrancar el backend.

## 7. Pendiente

- Fase 1C.3: conectar el proveedor real de pagos al webhook normalizado y
  definir checkout/link de pago.
- Enforcement de `maxWarehouses` cuando exista el endpoint de bodegas.
- RLS para tablas de auth con lookup security-definer.
- Jobs/workers con contexto tenant.
- Limpieza final de `User.companyId`, `User.role`, `UserRole` cuando el cutover
  esté validado.
