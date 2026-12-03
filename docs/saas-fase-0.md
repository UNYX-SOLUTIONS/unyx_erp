# Fase 0 — Arquitectura SaaS multi-tenant (decisiones)

> **Estado:** aprobada el 2026-12-01. Este documento define el objetivo. Fase 1A (Membership/PlatformAdmin/TenantIntegration + switch), 1B.1 (tenant keys), 1B.2 (RLS + rol `unyx_app`), 1B.3 (invitaciones/workspaces de usuarios existentes), 1C (consola de plataforma, planes e impersonación auditada), 1C.1 (límites de plan y facturación manual) y 1C.2 (suscripciones, recurrencia, dunning y webhook de conciliación) están implementadas; ver [`saas-fase-1.md`](./saas-fase-1.md). El conector con la pasarela real (1C.3) sigue pendiente de proveedor/credenciales.
>
> **Alcance:** ERP Unyx como SaaS multi-tenant. Altosa Infrastructure queda como integración dedicada del tenant Altosa (caso legado), no como base compartida del SaaS.

## 1. Resumen ejecutivo

Decisiones cerradas:

1. **ERP = system of record de los nuevos tenants** para catálogo, inventario, pedidos, ventas, compras, clientes, pagos, contabilidad, RRHH y auditoría.
2. **Altosa = integración dedicada del tenant Altosa** (cliente original y su IA). Los tenants nuevos **no** usan Altosa.
3. **Aislamiento inicial:** una sola base PostgreSQL y un solo esquema, con `companyId` obligatorio, RLS y repositorios tenant-aware. **Sin sharding y sin esquema/BD por empresa al registrar.**
4. **Identidad global + Membership por workspace:** `User` es global; `Company` es el workspace; `Membership` une ambos; `PlatformAdmin` vive en un plano separado.
5. **Roles por workspace** con permisos granulares y segregación de funciones (quien crea no necesariamente aprueba).
6. **Monolito modular:** `tenancy`, `catalog`, `inventory`, `orders`, `sales`, `purchases`, `integrations`, `accounting`, `billing`, `audit`. Sin microservicios prematuros.
7. **Escalabilidad física por etapas:** primero índices/RLS/pooling; después réplicas y particiones de tablas de alto volumen; esquema/BD por tenant solo para clientes enterprise; sharding como último recurso.

## 2. Glosario

| Término | Definición |
|---|---|
| Plataforma | Unyx SaaS: administración de empresas, planes, soporte y operación global. |
| Tenant / Workspace | Una empresa cliente dentro del ERP. Es el límite lógico de datos. |
| Usuario | Identidad global con email/contraseña. No pertenece a una sola empresa por diseño. |
| Membership | Relación `User + Company + Role` con estado y flag de owner. |
| Rol | Conjunto de permisos dentro de un workspace. |
| Permiso | Acción atómica (`orders.approve`, `inventory.adjust`, etc.). |
| PlatformAdmin | Usuario de Unyx que administra la plataforma, no un tenant. |
| TenantIntegration | Configuración de una integración externa para un tenant (Altosa, Kommo, Contifico, Meta, n8n). |
| Tenant Altosa | El cliente original que conserva Altosa Infrastructure como integración dedicada. |

## 3. Identidad, empresas y responsabilidades

### 3.1 Modelo objetivo

```text
PLATAFORMA (Unyx)
  PlatformAdmin (owner/admin/support/billing)
  PlatformAuditLog
  Planes, feature flags, catálogos globales

TENANT (workspace)
  Company
    Membership (User × Company × Role, isOwner, status)
    Role / Permission / RolePermission
    Invitation
    Datos de negocio (customers, productos, inventario, pedidos, ...)
  TenantIntegration (por proveedor externo)
```

Reglas:

- Un `User` puede tener varias `Membership` (una por empresa).
- El `companyId` activo siempre viene del JWT/sesión, nunca del body/query.
- Cambiar de workspace exige validar la membership y emitir un token nuevo.
- `PlatformAdmin` no obtiene permisos de tenant por defecto; si necesita soporte, usa impersonación explícita y auditada.
- Los servicios (n8n, workers, conectores) usan cuentas de servicio/API keys **por tenant**, no una identidad humana ni una key global.
- El último owner de un workspace no puede eliminarse ni degradarse; la transferencia de ownership es una acción auditada.

### 3.2 Modelo Prisma propuesto

> Propuesta de diseño para Fase 1; no aplicada todavía. Es un fragmento orientativo: omite relaciones inversas de negocio y campos existentes que no cambian.

```prisma
enum CompanyStatus {
  TRIAL
  ACTIVE
  SUSPENDED
  CANCELLED
}

enum MembershipStatus {
  INVITED
  ACTIVE
  SUSPENDED
  REMOVED
}

enum PlatformAdminLevel {
  OWNER
  ADMIN
  SUPPORT
  BILLING
}

enum IntegrationProvider {
  ALTOSA
  KOMMO
  CONTIFICO
  META
  N8N
}

enum IntegrationMode {
  ERP_NATIVE
  EXTERNAL_DEDICATED
  EXTERNAL_CONNECTOR
}

model User {
  id             String   @id @default(cuid())
  email          String   @unique
  username       String   @unique
  passwordHash   String
  firstName      String
  lastName       String
  avatarUrl      String?
  phone          String?
  isActive       Boolean  @default(true)
  emailVerified  Boolean  @default(false)
  lastLoginAt    DateTime?
  failedAttempts Int      @default(0)
  lockedUntil    DateTime?
  createdAt      DateTime @default(now())
  updatedAt      DateTime @updatedAt
  deletedAt      DateTime?

  memberships   Membership[]
  sessions      Session[]
  platformAdmin PlatformAdmin?
  auditLogs     AuditLog[]
}

model Company {
  id            String        @id @default(cuid())
  name          String
  slug          String        @unique
  legalName     String?
  taxId         String?       @unique
  country       String        @default("EC")
  email         String?
  phone         String?
  address       String?
  logoUrl       String?
  currency      String        @default("USD")
  timezone      String        @default("America/Guayaquil")
  locale        String        @default("es-EC")
  status        CompanyStatus @default(TRIAL)
  trialEndsAt   DateTime?
  settings      Json?
  orderSequence Int           @default(0)
  createdById   String?
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
  deletedAt     DateTime?

  memberships        Membership[]
  roles              Role[]
  invitations        Invitation[]
  tenantIntegrations TenantIntegration[]
  // relaciones de negocio existentes...
}

model Membership {
  id          String           @id @default(cuid())
  userId      String
  companyId   String
  roleId      String
  isOwner     Boolean          @default(false)
  status      MembershipStatus @default(ACTIVE)
  invitedById String?
  joinedAt    DateTime         @default(now())
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt

  user    User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  company Company @relation(fields: [companyId], references: [id], onDelete: Cascade)
  role    Role    @relation(fields: [roleId], references: [id])

  @@unique([userId, companyId])
  @@index([companyId, status])
  @@index([userId, status])
}

model PlatformAdmin {
  id          String             @id @default(cuid())
  userId      String             @unique
  level       PlatformAdminLevel
  isActive    Boolean            @default(true)
  createdById String?
  createdAt   DateTime           @default(now())
  updatedAt   DateTime           @updatedAt

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)
}

model Invitation {
  id          String    @id @default(cuid())
  companyId   String
  email       String
  roleId      String
  token       String    @unique
  invitedById String?
  expiresAt   DateTime
  acceptedAt  DateTime?
  createdAt   DateTime  @default(now())

  @@unique([companyId, email])
  @@index([email])
}

model TenantIntegration {
  id        String             @id @default(cuid())
  companyId String
  provider  IntegrationProvider
  mode      IntegrationMode    @default(ERP_NATIVE)
  isEnabled Boolean            @default(true)
  config    Json?
  secretRef String?
  createdAt DateTime           @default(now())
  updatedAt DateTime           @updatedAt

  company Company @relation(fields: [companyId], references: [id], onDelete: Cascade)

  @@unique([companyId, provider])
  @@index([companyId, isEnabled])
}

model PlatformAuditLog {
  id              String   @id @default(cuid())
  platformAdminId String
  action          String
  entity          String
  entityId        String?
  targetCompanyId String?
  metadata        Json?
  ipAddress       String?
  userAgent       String?
  createdAt       DateTime @default(now())

  @@index([platformAdminId])
  @@index([targetCompanyId])
  @@index([createdAt])
}
```

Decisiones de este modelo:

- `Membership.roleId` = **un rol principal por workspace**. Si más adelante se necesita multi-rol, se agrega `MembershipRole`; no se implementa ahora.
- `isOwner` separa ownership (billing, borrado, transferencia) del rol operativo.
- `User.email` deja de limitar a una sola empresa: puede tener varias memberships.
- `Session` incorpora `membershipId` y `companyId` activos (o una sesión por workspace) para que el refresh token no permita saltar de tenant.
- `User.isSuperAdmin` y `CompanyRole` se conservan como legado durante 1A/1B y se retiran al final del cutover; se reemplazan por `PlatformAdmin` y `Membership`.
- Los secretos de integración no van en `config`; `secretRef` apunta a un gestor de secretos o a un valor cifrado.

### 3.3 Autenticación y sesión

- El access token lleva: `sub`, `activeCompanyId`, `membershipId`, `roleId`, `sessionId`, `isPlatformAdmin`/nivel. Los permisos se resuelven en el backend y se cachean por membership; no se confía en permisos enviados por el cliente.
- Login:
  - Un usuario con una sola membership activa entra directo.
  - Un usuario con varias memberships recibe una selección de workspace o un token temporal de selección; no puede acceder a datos sin elegir.
- Refresh: valida que la membership siga `ACTIVE` y que la empresa no esté suspendida.
- Cambio de workspace: endpoint autenticado que verifica membership, rota sesión/tokens y actualiza el tenant activo.
- Invitaciones: crean una membership al aceptar; un email existente se asocia a una nueva empresa sin duplicar identidad.
- PlatformAdmin: login separado o flag explícito; impersonación solo con auditoría y preferentemente solo lectura por defecto.

### 3.4 Migración desde el modelo actual

El código actual tiene `User.companyId`, `User.role (OWNER|ADMIN|MEMBER)`, `UserRole` y `Invitation.role`. La Fase 1 debe:

1. Crear `Membership` y `PlatformAdmin`.
2. Backfill: por cada `User`, crear una membership con su `companyId`, su rol RBAC actual y `isOwner = (role === OWNER)`.
3. Mapear roles actuales:
   - `OWNER` → `Membership.isOwner = true` + rol Admin.
   - `ADMIN` → rol Admin (sin billing/ownership).
   - `MEMBER` → rol Seller/Viewer según corresponda.
   - Los roles actuales `Admin/Manager/Seller/Viewer` se conservan como base;
     Fase 1 agrega `Operations`, `Warehouse` y `Accounting` a la matriz.
4. Migrar `Invitation.role` a `roleId`.
5. Añadir `companyId/membershipId` a `Session`; invalidar sesiones una vez y forzar re-login.
6. Mantener `User.companyId`/`User.role` como campos legacy durante el periodo de transición y retirarlos después del cutover.
7. Backfill de `companyId` en tablas hijas antes de activar RLS.

## 4. Propiedad de datos y Altosa

### 4.1 Matriz de dominios

| Dominio | Dueño | Notas |
|---|---|---|
| Plataforma (planes, feature flags, catálogo de permisos) | Unyx plataforma | Global; no pertenece a un tenant. |
| Empresas, memberships, roles, invitaciones | ERP | Núcleo de tenancy. |
| Clientes, proveedores, productos, variantes, categorías | ERP (nuevos tenants) | Altosa solo para el tenant legado. |
| Bodegas, stock, movimientos, transferencias | ERP (nuevos tenants) | Contifico puede ser fuente externa por tenant. |
| Pedidos, ventas, compras, pagos, facturas, contabilidad | ERP | Transaccional; no se delega a Altosa. |
| RRHH | ERP | Tenant-scoped. |
| Auditoría | ERP | `companyId` obligatorio. |
| Leads / CRM | Kommo | ERP guarda snapshot/mapeo; Kommo es el CRM. |
| Contabilidad/facturación externa | Contifico (si el tenant lo usa) | Fuente externa por tenant; ERP mantiene mapeos y estado. |
| Catálogo Meta | Meta | Mapeo por variante y tenant. |
| Automatización | n8n | Workers con `tenantId` y credenciales por tenant. |
| Catálogo/IA del tenant Altosa | Altosa dedicada | Excepción legacy; no se comparte con otros tenants. |

### 4.2 Altosa como integración dedicada

Decisión: **Altosa no se convierte en la base multi-tenant del SaaS.**

- El tenant Altosa conserva su instancia, su PostgreSQL y su API key como integración dedicada (`TenantIntegration` con `provider=ALTOSA`, `mode=EXTERNAL_DEDICATED`).
- Los tenants nuevos nacen con `mode=ERP_NATIVE` y no tienen integración Altosa.
- El BFF debe enrutar el catálogo así:
  - Si existe `TenantIntegration(companyId, ALTOSA, EXTERNAL_DEDICATED, enabled)` → usar el adaptador Altosa actual.
  - En caso contrario → usar el catálogo nativo del ERP.
- n8n/IA del tenant Altosa siguen usando Altosa; los nuevos tenants deben usar APIs/eventos tenant-scoped del ERP.
- No se comparte la API key de Altosa entre tenants ni se expone la base de Altosa al ERP.
- Si en el futuro se quiere migrar el catálogo del tenant Altosa al ERP, se hace como proyecto de migración de datos de ese tenant, no como requisito del SaaS.
- Hasta completar el catálogo nativo (Fase 2), el onboarding de nuevos tenants puede habilitarse sin catálogo/inventario completo; no se debe redirigir a Altosa como atajo.

### 4.3 Auditoría de tenant key en el schema actual

Modelos que **no** tienen `companyId` hoy. En Fase 1 se debe decidir por cada uno: agregar `companyId` (preferido) o proteger con RLS mediante el padre.

| Modelo | Tipo | Acción recomendada |
|---|---|---|
| `Company` | Raíz del tenant | Es el tenant; no aplica `companyId`. |
| `Permission` | Global | Catálogo global; sin RLS de tenant. |
| `Session` | Auth | Añadir `companyId`/`membershipId` activos. |
| `UserRole` | Auth/RBAC | Reemplazar por `Membership`. |
| `RolePermission` | RBAC | Proteger por `Role.companyId` o agregar `companyId`. |
| `ProductVariant`, `Stock`, `StockMovement` | Catálogo/inventario | Agregar `companyId` + índices. |
| `PurchaseOrderItem`, `GoodsReceipt` | Compras | Agregar `companyId` o FK compuesta con la orden. |
| `SaleItem`, `Payment`, `Invoice` | Ventas/facturación | Agregar `companyId` o FK compuesta con la venta. |
| `JournalLine` | Contabilidad | Agregar `companyId` o FK compuesta con el asiento. |
| `Position`, `Attendance`, `Payroll` | RRHH | Agregar `companyId` o FK compuesta con el empleado. |
| `MetaCatalogFeed`, `KbProductVariant` | Integración/catálogo | Agregar `companyId`. |

El módulo de pedidos ya usa el patrón correcto (`OrderItem` y `OrderStatusHistory` con `companyId` y FK compuesta); replicarlo en las tablas hijas restantes.

### 4.4 Integraciones por tenant

- Cada integración externa tiene su fila `TenantIntegration` con modo, configuración no secreta y referencia al secreto.
- Contifico, Kommo, Meta y n8n se configuran por tenant; nunca con una credencial global del SaaS.
- Los mapeos externos (`external_id`, `retailer_id`, etc.) incluyen `companyId`.
- Sincronización con outbox/idempotencia; una integración caída no bloquea la operación interna.
- n8n recibe `tenantId` en el payload y opera con credenciales de ese tenant.

## 5. Roles y permisos

### 5.1 Plataforma vs tenant

**Plataforma (no acceso directo a datos de tenant):**

- `PlatformOwner`: todo el plano de plataforma.
- `PlatformAdmin`: empresas, usuarios de plataforma, planes, soporte.
- `Support`: lectura y impersonación auditada; sin cambios por defecto.
- `Billing`: planes, suscripciones, facturación SaaS.

**Tenant:**

- `Owner`: ownership, billing del tenant, configuración, roles, integraciones.
- `Admin`: operación completa, usuarios/memberships e integraciones; sin transferir ownership ni billing.
- `Operations`: pedidos, ventas, compras, inventario, clientes/proveedores, reportes.
- `Sales`: pedidos/ventas (crear/editar), clientes, catálogo lectura, inventario lectura.
- `Warehouse`: inventario (ajustes/transferencias), recepción de compras, preparación de pedidos.
- `Accounting`: pagos/aprobaciones contables, ventas/compras lectura, contabilidad, reportes, auditoría lectura.
- `Viewer`: solo lectura.

### 5.2 Matriz resumida

Símbolos: **F** = completo (según aplique), **RW** = crear/editar/leer, **R** = solo lectura, **A** = aprobar, **—** = sin acceso.

| Módulo | Owner | Admin | Operations | Sales | Warehouse | Accounting | Viewer |
|---|---|---|---|---|---|---|---|
| Dashboard / Reportes | F | F | RW | R | R | R | R |
| Pedidos | F | F | F | RW | R | R | R |
| Aprobar pedidos | A | A | A | — | — | — | — |
| Ventas | F | F | F | RW | R | R | R |
| Compras | F | F | F | — | RW (recibir) | R | R |
| Aprobar compras | A | A | A | — | — | — | — |
| Clientes / Proveedores | F | F | F | RW | R | R | R |
| Catálogo | F | F | RW | R | R | R | R |
| Inventario | F | F | RW | R | RW | R | R |
| Aprobar ajustes de inventario | A | A | A | — | — | — | — |
| Contabilidad | F | F | R | — | — | RW | R |
| Pagos / aprobaciones | A | A | — | — | — | A | — |
| Usuarios / Memberships | F | F | — | — | — | — | — |
| Roles | F | R | — | — | — | — | — |
| Configuración del workspace | F | RW | — | — | — | — | — |
| Integraciones | F | F | — | — | — | R | — |
| Auditoría | F | F | R | — | — | R | — |
| Billing del tenant | F | — | — | — | — | — | — |

Reglas de segregación:

- Quien crea un pedido no debería aprobar su pago.
- Sales no aprueba pedidos ni pagos.
- Warehouse puede ajustar inventario, pero Operations/Admin aprueba ajustes.
- Solo Owner transfiere ownership, cambia billing o elimina el workspace.
- Solo Owner gestiona roles; Admin puede asignar roles existentes al invitar/editar memberships.
- PlatformAdmin no hereda permisos de tenant; la impersonación es explícita y auditada.

### 5.3 Permisos propuestos

Además de los CRUD actuales, agregar acciones de negocio:

- `orders.create`, `orders.read`, `orders.update`, `orders.approve`, `orders.cancel`
- `sales.create`, `sales.read`, `sales.update`, `sales.cancel`, `sales.invoice`
- `purchases.create`, `purchases.read`, `purchases.update`, `purchases.approve`, `purchases.receive`
- `inventory.read`, `inventory.adjust`, `inventory.transfer`, `inventory.approve`
- `catalog.create`, `catalog.read`, `catalog.update`, `catalog.delete`
- `customers.create/read/update/delete`, `suppliers.create/read/update/delete`
- `accounting.read`, `accounting.post`, `accounting.close`
- `payments.read`, `payments.approve`
- `users.invite`, `users.read`, `users.update`, `users.remove`
- `roles.read`, `roles.manage`
- `settings.read`, `settings.update`
- `integrations.read`, `integrations.manage`
- `audit.read`
- `billing.read`, `billing.manage`
- Namespace plataforma: `platform.companies.*`, `platform.users.*`, `platform.plans.*`, `platform.support.impersonate`, `platform.audit.read`.

Los permisos actuales (`module.action`) se conservan y se amplían; el seed de permisos de Fase 1 debe crear los nuevos códigos y mapear los roles.

## 6. Aislamiento, seguridad y escalabilidad

### 6.1 Decisión de aislamiento

**Fase 1–2:** PostgreSQL compartido, esquema `public` compartido, `companyId` + RLS. Es el menor costo operativo y suficiente para decenas/cientos de tenants con índices correctos.

**Enterprise (fase posterior):** evaluar esquema o base de datos dedicada por tenant para requisitos de compliance, data residency o backups independientes.

**Sharding:** solo si las métricas de un único primario ya no alcanzan; implica coordinar transacciones, joins, migraciones y soporte. No es parte del diseño inicial.

### 6.2 RLS (Row-Level Security)

- Rol de aplicación **sin** ownership de tablas; RLS forzado (`FORCE ROW LEVEL SECURITY`).
- Política base: `company_id = current_setting('app.company_id', true)::text`.
- `SET LOCAL app.company_id = ...` dentro de la transacción de cada request; nunca `SET` a nivel de sesión.
- Migraciones con un rol distinto; la app no ejecuta DDL.
- Prisma: wrapper de transacción/extensión que abre transacción, fija el tenant y ejecuta la operación.
- Workers/jobs: mismo contexto por tenant.
- RLS es defensa en profundidad; el filtro `companyId` en repositorios sigue siendo obligatorio.
- Pruebas: con dos empresas, una consulta sin `where` de tenant debe devolver 0 filas; un usuario de A no puede leer B ni por ID.

### 6.3 Estándares por capa

- **JWT/sesión:** tenant activo, membership, rotación, revocación; refresh validado contra membership.
- **DB:** `companyId` en tablas de negocio; unique compuestos; índices que empiezan por `companyId`; FKs compuestas cuando aplique.
- **Storage:** prefijo `companies/{companyId}/...`; URLs firmadas; sin buckets compartidos sin control.
- **Caché:** claves `company:{id}:...`; invalidación por tenant.
- **Colas/jobs:** payload con `companyId`; idempotency key por tenant.
- **Logs/métricas:** `tenantId` y `requestId`; sin tokens ni PII innecesaria.
- **Secretos:** por tenant, cifrados; rotación; nunca en logs.
- **Auditoría:** toda mutación con `companyId`, actor, membership, IP y user-agent.
- **Backups/PITR:** probar restauración; exportación/borrado por tenant; retención definida.
- **Rate limits/cuotas:** por tenant y por endpoint; evitar noisy neighbor.

### 6.4 Cuándo particionar o shardear

| Necesidad | Técnica | Cuándo |
|---|---|---|
| Tablas de auditoría/movimientos muy grandes | Partición por tiempo | Cuando el volumen lo justifique. |
| Tabla multi-tenant enorme | Partición por hash de `companyId` | Solo con medición y cuidado de FKs/unique. |
| Aislamiento fuerte para enterprise | Esquema o BD por tenant | Compliance, data residency, backups dedicados. |
| Escala horizontal extrema | Sharding | Último recurso; no en Fase 1–2. |

La partición no sustituye el aislamiento lógico; el sharding no se justifica por “tener muchas empresas” sin métricas.

## 7. Provisión de un workspace

Al registrar una empresa, en una transacción:

1. Crear `Company` (estado `TRIAL`, moneda/timezone/locale).
2. Crear/buscar `User` global.
3. Crear `Membership` del owner (`isOwner=true`, rol Admin).
4. Crear roles de sistema y permisos por empresa.
5. Crear bodega/sucursal por defecto.
6. Crear configuración y secuencias por empresa.
7. Crear `TenantIntegration` necesarias (para el tenant Altosa legacy: ALTOSA dedicada; para nuevos: sin Altosa).
8. Registrar auditoría y evento de bienvenida.

En segundo plano (idempotente):

- Namespace de storage, caché, índice de búsqueda.
- Email de bienvenida.
- Configuración inicial de integraciones (credenciales pendientes).

No se crea una base ni un esquema por empresa en Fase 1. El workspace es lógico.

## 8. Plan de implementación Fase 1

### 8.1 Entregables

1. **Schema/migración:** `Membership`, `PlatformAdmin`, `TenantIntegration`, `PlatformAuditLog`; `Invitation.roleId`; `Session` con membership/company; `companyId` en tablas hijas críticas; backfill.
2. **Auth:** JWT/sesión con tenant activo; login multi-workspace; switch; refresh; invitaciones; registro/provisión; guard de PlatformAdmin; impersonación auditada.
3. **Tenant context + RLS:** roles DB, políticas, wrapper Prisma, `SET LOCAL`, tests cross-tenant.
4. **API:** endpoints de memberships, roles, workspace, platform admin; eliminar `companyId` de DTOs; reemplazar bypass `isSuperAdmin`; auditoría.
5. **Frontend:** selector de workspace, miembros/roles, consola de plataforma, adaptación del auth store.
6. **Migración de datos:** backfill de memberships y `companyId` en tablas hijas; validaciones de integridad.
7. **Altosa:** `TenantIntegration` del tenant legado; catálogo nativo del ERP como ruta por defecto para nuevos tenants.

### 8.2 Orden y estrategia

- Migraciones aditivas y feature flag para el nuevo auth.
- Backfill en job separado; período de doble lectura controlado.
- Invalidación planificada de sesiones en el cutover.
- No eliminar campos legacy (`User.companyId`, `User.role`, `UserRole`) hasta validar el nuevo modelo.
- Antes de activar RLS: backfill completo de `companyId` y pruebas con dos empresas.

### 8.3 Criterios de aceptación

- Un usuario puede pertenecer a dos empresas y cambiar de workspace sin filtrar datos.
- Un usuario de la empresa A recibe 404/403 al pedir IDs de la empresa B.
- RLS bloquea consultas sin tenant aunque el código olvide el `where`.
- Invitación de un email existente crea membership sin duplicar usuario.
- El último owner no puede eliminarse; la transferencia queda auditada.
- PlatformAdmin no accede a datos de tenant sin impersonación auditada.
- El tenant Altosa sigue operando con su integración dedicada.
- Un tenant nuevo no llama a Altosa y usa el catálogo/inventario del ERP.
- Provisión de workspace crea defaults y es idempotente.
- Tests de aislamiento en CI con dos empresas.

### 8.4 Fases posteriores

- **Fase 2 — Dominio y Altosa:** catálogo/inventario/pedidos nativos para todos
  los tenants; adaptador Altosa solo para el tenant legado; integraciones por
  tenant (Contifico/Kommo/Meta/n8n) con secretos y outbox; migración opcional
  del catálogo Altosa.
- **Fase 3 — Escala:** PgBouncer, réplicas de lectura, partición de tablas de
  alto volumen, cuotas por tenant y aislamiento enterprise (esquema/BD por
  tenant) cuando el negocio lo justifique.

### 8.5 Fuera de alcance de Fase 1

- Sharding, esquema/BD por tenant.
- Multi-rol por membership (se evalúa después).
- Facturación SaaS completa y planes avanzados (se puede dejar un plan básico).
- Migración del catálogo del tenant Altosa al ERP.
- Microservicios o extracción de módulos.

## 9. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| Pérdida/duplicación al migrar `User.companyId` | Backfill idempotente, validaciones, backup, feature flag. |
| Roles actuales ambiguos (`CompanyRole` vs RBAC) | Matriz de mapeo explícita y revisión de permisos. |
| Tablas hijas sin `companyId` | Auditoría y backfill antes de RLS; FKs compuestas. |
| Fuga cross-tenant por query sin filtro | RLS + tests + repositorios tenant-aware + revisión. |
| RLS no aplica al rol owner | Rol de app sin ownership y `FORCE RLS`. |
| Altosa legacy se mezcla con SaaS | `TenantIntegration` + routing explícito; nuevos tenants sin Altosa. |
| n8n con credenciales compartidas | Credenciales por tenant y contexto en workflows. |
| Sesiones antiguas sin tenant | Cutover planificado; invalidar sesiones. |
| PlatformAdmin con acceso amplio | Plano separado, permisos mínimos, impersonación auditada. |
| Complejidad prematura | Monolito modular, sin sharding, entregas por fases. |

## 10. Decisiones pendientes

- Conector con proveedor real de pagos/checkout y enforcement de bodegas (el
  catálogo de planes, límites de usuarios/pedidos, suscripciones, recurrencia,
  dunning y webhook de conciliación ya existen).
- Multi-rol por membership y roles personalizados.
- SSO/MFA y políticas de contraseña.
- Unicidad de `taxId` y múltiples workspaces por misma entidad legal.
- Aislamiento enterprise (esquema/BD por tenant) y requisitos de data residency.
- Migración opcional del catálogo del tenant Altosa al ERP.
- Estrategia de retención/exportación/borrado de datos por tenant.

## 11. Checklist de aprobación Fase 0

- [x] Modelo de identidad: `User` global + `Membership` + `PlatformAdmin`.
- [x] Altosa como integración dedicada del tenant legado.
- [x] ERP como system of record de nuevos tenants.
- [x] Shared PostgreSQL + `companyId` + RLS; sin sharding inicial.
- [x] Roles/permisos del tenant y de plataforma definidos.
- [x] Matriz de propiedad de datos y auditoría de tenant keys.
- [x] Provisión de workspace definida.
- [x] Plan de Fase 1 y criterios de aceptación.
