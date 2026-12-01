# Fase 1 — Identidad, workspaces y membresías (estado)

> **Estado:** Fase 1A implementada el 2026-12-01. Fase 1B (RLS + tenant keys) y
> Fase 1C (consola de plataforma) quedan pendientes.
>
> Objetivo de Fase 1: `User` global + `Membership` por workspace +
> `PlatformAdmin`, con permisos por workspace y cambio de espacio de trabajo.
> Ver contexto en [`saas-fase-0.md`](./saas-fase-0.md).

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

### Fase 1B — Aislamiento físico/lógico completo

- Añadir `companyId` a tablas hijas que hoy no lo tienen:
  `ProductVariant`, `Stock`, `StockMovement`, `PurchaseOrderItem`,
  `GoodsReceipt`, `SaleItem`, `Payment`, `Invoice`, `JournalLine`, `Position`,
  `Attendance`, `Payroll`, `MetaCatalogFeed`, `KbProductVariant`.
- Backfill de esos `companyId` y FKs compuestas donde aplique.
- Roles DB separados (app/migración), `FORCE ROW LEVEL SECURITY`, políticas por
  `companyId`, `SET LOCAL app.company_id`, wrapper Prisma.
- Tests cross-tenant y RLS.
- Invitar/aceptar usuarios existentes en un segundo workspace desde la UI.
- Endpoint/UI para crear un workspace nuevo desde una cuenta existente.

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

## 4. Despliegue de Fase 1A

1. Backup de PostgreSQL del ERP (obligatorio).
2. `pnpm prisma:deploy` (aplica migraciones).
3. `pnpm backfill:memberships` (idempotente).
4. Reiniciar backend y frontend.
5. Verificar login, `GET /auth/me`, selector de workspace y permisos.

> En el entorno local la base `localhost:5435/unyx_erp` estaba detenida al
> cerrar esta fase; por eso la migración no se aplicó localmente. Al levantar la
> base, ejecutar los pasos 2 y 3 antes de probar el login.

## 5. Verificación realizada

- 10 migraciones aplicadas sobre PostgreSQL 17 desechable; `No difference
  detected`.
- Backfill de memberships probado sobre usuarios/roles existentes.
- Creación lazy de membership al iniciar sesión.
- Login con dos workspaces; switch entre ambos.
- Viewer en workspace secundario: `orders.read` permitido, `orders.create` 403.
- Admin/Owner en workspace primario: permisos completos.
- Refresh de sesión conserva el workspace activo.
- Registro crea empresa, owner membership y permisos completos.
- `pnpm type-check`, `pnpm lint` y `pnpm build` del backend y frontend.
