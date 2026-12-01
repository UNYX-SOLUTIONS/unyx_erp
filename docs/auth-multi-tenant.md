# Autenticación y autorización multi-tenant (ERP Unyx)

> Estado: 2026-11-09. Vive **solo** en la base PostgreSQL del ERP (`unyx-postgres`).
> No toca la base de Altosa ni el catálogo del cliente.
>
> **Actualización 2026-12-01 (Fase 1A):** el auth ya usa `User` global +
> `Membership` por workspace + `PlatformAdmin`; login/refresh/me devuelven
> `memberships`, y `POST /auth/switch-company` cambia el workspace activo. Este
> documento describe el modelo anterior de una sola empresa y se conserva como
> referencia de transición. Ver [`saas-fase-1.md`](./saas-fase-1.md) y
> [`saas-fase-0.md`](./saas-fase-0.md).

## 1. Modelo

```text
Company (tenant)
  id, name, slug @unique, timestamps
  └── User[] (companyId)
  └── Invitation[] (companyId)

User
  id, companyId, email @unique, passwordHash
  firstName, lastName
  role: CompanyRole (OWNER | ADMIN | MEMBER)
  isActive, emailVerified, timestamps

Invitation
  id, companyId, email, role
  token @unique, expiresAt (48 h), createdAt
  @@unique([companyId, email])
```

Notas:

- El enum se llama `CompanyRole` porque el modelo RBAC existente ya usa el nombre
  `Role` (roles configurables por empresa: Admin, Manager, Seller, Viewer).
  `User.role` es la capa SaaS; `UserRole`/`RolePermission` sigue siendo la capa
  de permisos granulares.
- `User.email` es único global. En el modelo actual un email no puede
  pertenecer a dos empresas; el objetivo Fase 0 elimina esa limitación mediante
  `Membership`.
- `Company.slug` se genera automáticamente desde el nombre si el registro no
  envía uno. Se usa para URLs/subdominios y es único.
- Las invitaciones se borran al aceptarlas o revocarlas. No son usuarios.
- Al crear un usuario se asigna un rol RBAC por defecto:
  `OWNER → Admin`, `ADMIN → Manager`, `MEMBER → Seller`.
- `isSuperAdmin` sigue existiendo para soporte interno y omite el filtro de
  empresa; los OWNER normales se crean con `isSuperAdmin=false`.

## 2. Flujos

### Registro inicial (crear empresa)

`POST /api/v1/auth/register`

```json
{
  "companyName": "Mi Empresa",
  "firstName": "Ana",
  "lastName": "Pérez",
  "email": "ana@miempresa.com",
  "password": "Secreta123"
}
```

Crea `Company` + `User` con `role=OWNER` en una transacción, siembra los roles
RBAC de la empresa, emite access token (body) y refresh token (cookie httpOnly).

### Invitar usuario

`POST /api/v1/invitations` (JWT; `OWNER` o `ADMIN`)

```json
{ "email": "carlos@miempresa.com", "role": "MEMBER" }
```

- Valida que el email no pertenezca ya a un usuario.
- Si ya existe una invitación pendiente para ese email en la empresa, la
  actualiza (nuevo token y nueva expiración de 48 h).
- Genera token UUID y envía el correo con
  `${APP_PUBLIC_URL}/register?invite=<token>`. Si SMTP no está configurado,
  registra el enlace en logs y lo devuelve en `invitation.inviteUrl` para que el
  administrador lo comparta manualmente.
- Un `ADMIN` no puede invitar con rol `OWNER`; solo un `OWNER`.

### Aceptar invitación

`GET /api/v1/auth/invitation/:token` (público) devuelve empresa, email y rol.

`POST /api/v1/auth/accept-invitation` (público)

```json
{
  "token": "<uuid>",
  "firstName": "Carlos",
  "lastName": "Ruiz",
  "password": "Secreta123"
}
```

Valida token y expiración, crea el usuario con el `companyId` y `role` de la
invitación, borra la invitación y devuelve tokens + sesión iniciada.

### Login / refresh / logout

- `POST /api/v1/auth/login` con `{ "identifier": "email@x.com", "password": "..." }`.
- `POST /api/v1/auth/refresh` lee el refresh token de la cookie httpOnly
  (`unyx_refresh_token`, path `/api/v1/auth`, SameSite=Lax). Rota la sesión.
- `POST /api/v1/auth/logout` revoca la sesión y limpia la cookie.
- `GET /api/v1/auth/me` devuelve usuario, empresa, rol y permisos RBAC.
- El access token se mantiene solo en memoria en el frontend; al recargar, el
  `AuthProvider` recupera la sesión con `/auth/refresh` usando la cookie.

## 3. Autorización y aislamiento

- `authenticate` verifica el JWT e inyecta `req.user = { id, companyId, role,
  branchId, isSuperAdmin }`.
- `requireRole('OWNER','ADMIN')` protege la gestión de usuarios e invitaciones.
- `requirePermission('products.update')` sigue protegiendo los permisos
  granulares existentes.
- **Toda query de datos del ERP usa `companyId` del token, nunca de un parámetro
  del cliente.** El módulo de productos y el staging local de Altosa ya fueron
  migrados a este patrón.
- Rutas afectadas:
  - `GET /api/v1/users` → solo usuarios de la empresa del token.
  - `GET /api/v1/invitations` → solo invitaciones de la empresa del token.
  - `DELETE /api/v1/invitations/:id` → borra solo si `id + companyId` coinciden.
  - `products`/`variants` → `companyId` del JWT en todas las lecturas/escrituras.

> **Alcance actual**: el catálogo Altosa sigue siendo una integración por
> despliegue. El aislamiento multi-tenant cubre las tablas propias del ERP
> (usuarios, invitaciones, staging local, auditoría). Si en el futuro varias
> empresas comparten un mismo Altosa, habrá que agregar un scope de catálogo
> por tenant en esa integración.

## 4. Variables de entorno

ERP (`backend/.env` local o `.env.production` en VPS):

```env
APP_PUBLIC_URL=http://localhost:3000   # URL del frontend para el link de invitación
COOKIE_SECURE=false                    # true obligatorio con HTTPS en producción

# Opcional: si falta, la invitación queda en logs y se devuelve inviteUrl
SMTP_HOST=smtp.example.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
SMTP_FROM=Unyx ERP <no-reply@unyxsolutions.com>
```

Los tokens de Meta/Contifico/Kommo siguen viviendo solo en Altosa.

## 5. Migración

`backend/prisma/migrations/20261109213000_multi_tenant_auth/migration.sql`:

- crea el enum `CompanyRole`;
- agrega `companies.slug` con backfill y unicidad;
- agrega `users.role` y asigna `OWNER` a superadmins y al usuario más antiguo de
  cada empresa sin OWNER;
- crea `invitations` con FK a `companies` y expiración.

El contenedor del backend ejecuta `prisma migrate deploy` al iniciar
(`backend/Dockerfile`). No hay migración en Altosa.

## 6. Endpoints nuevos

| Método | Ruta | Auth | Uso |
|---|---|---|---|
| POST | `/api/v1/auth/register` | público | Crear empresa + OWNER |
| POST | `/api/v1/auth/login` | público | Login |
| POST | `/api/v1/auth/refresh` | cookie | Renovar access token |
| POST | `/api/v1/auth/logout` | cookie | Cerrar sesión |
| GET | `/api/v1/auth/me` | JWT | Usuario + empresa + permisos |
| GET | `/api/v1/auth/invitation/:token` | público | Datos de la invitación |
| POST | `/api/v1/auth/accept-invitation` | público | Crear usuario invitado |
| GET | `/api/v1/users` | JWT OWNER/ADMIN | Miembros de la empresa |
| GET | `/api/v1/invitations` | JWT OWNER/ADMIN | Invitaciones de la empresa |
| POST | `/api/v1/invitations` | JWT OWNER/ADMIN | Invitar |
| DELETE | `/api/v1/invitations/:id` | JWT OWNER/ADMIN | Revocar |

## 7. Frontend

- `/login`: login por email/contraseña.
- `/register`: crea empresa. Con `?invite=<token>` muestra el flujo de aceptación.
- `Ajustes → Usuarios` (`/operations/settings/users`): miembros, invitación con
  rol, enlaces pendientes y revocación. Solo visible para OWNER/ADMIN.
- El access token no se persiste en `localStorage`; el refresh token vive en
  cookie httpOnly y no es accesible desde JavaScript.

## 8. Verificación rápida

```bash
# Backend
cd backend
pnpm type-check && pnpm build

# Frontend
cd frontend
pnpm type-check && pnpm lint && pnpm build

# Prueba manual
curl -i -c cookies.txt -H "Content-Type: application/json" \
  -d '{"companyName":"Demo","firstName":"Ana","lastName":"Perez","email":"ana@demo.com","password":"Secreta123"}' \
  http://localhost:4001/api/v1/auth/register
```

Comprobar que la respuesta no contiene `refreshToken`, que la cookie
`unyx_refresh_token` es `HttpOnly`, y que `GET /api/v1/users` con el access token
solo devuelve usuarios de la empresa creada.
