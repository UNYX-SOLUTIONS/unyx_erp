# Autenticación y autorización multi-tenant (ERP Unyx)

> **Estado: 2026-12-01 (Fases 1A/1B.2).** Vive **solo** en la base PostgreSQL
> del ERP (`unyx-postgres`). No toca la base de Altosa ni el catálogo del
> cliente.
>
> Modelo anterior (`User.companyId` como única empresa) queda como legado de
> transición. Contexto y fases: [`saas-fase-0.md`](./saas-fase-0.md) y
> [`saas-fase-1.md`](./saas-fase-1.md).

## 1. Modelo actual

```text
Company (workspace/tenant)
  id, name, slug @unique, status, trialEndsAt, settings, country
  └── Membership[]
  └── Invitation[]
  └── Role[]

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
  company scope**. `PlatformAdmin` es el modelo objetivo; su consola e
  impersonación quedan para Fase 1C.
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
  "isSuperAdmin": false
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
  permiten cambiar de workspace. La consola `PlatformAdmin` aún no existe.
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
- `POST /api/v1/auth/accept-invitation` crea un usuario nuevo + membership.
- **Pendiente 1B.3:** invitar/aceptar un email que ya tiene cuenta para unirse a
  un segundo workspace desde la UI.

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
- `GET /api/v1/auth/me`
- `GET /api/v1/users`
- `GET/POST/DELETE /api/v1/invitations`
- `GET /api/v1/auth/invitation/:token`
- `POST /api/v1/auth/accept-invitation`

## 6. Migraciones y operación

- `20261109213000_multi_tenant_auth`: base de Company/User/Role/Invitation.
- `20261201160000_memberships_platform`: Membership, PlatformAdmin,
  TenantIntegration, PlatformAuditLog, sesiones/invitaciones.
- `20261201190000_tenant_keys_children`: `companyId` en tablas hijas.
- `20261201210000_enable_rls`: RLS, rol `unyx_app`, políticas.
- Backfill: `pnpm backfill:memberships` (idempotente).
- RLS local: definir `APP_DB_PASSWORD`/`DATABASE_URL_APP` y ejecutar
  `pnpm rls:setup-role` después de migrar.
- Producción: `.env.production` requiere `DATABASE_URL_APP` y
  `APP_DB_PASSWORD`; `deploy-prod.sh` aplica migraciones y configura el rol
  antes de arrancar el backend.

## 7. Pendiente

- Fase 1B.3: invitaciones/aceptación de usuarios existentes y creación de
  workspaces nuevos desde una cuenta existente.
- Fase 1C: consola `PlatformAdmin`, impersonación auditada, billing.
- RLS para tablas de auth con lookup security-definer.
- Jobs/workers con contexto tenant.
- Limpieza final de `User.companyId`, `User.role`, `UserRole` cuando el cutover
  esté validado.
