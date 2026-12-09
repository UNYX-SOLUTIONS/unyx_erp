# Módulo de Pedidos (ERP Unyx) — estado 2026-12-01

> **Estado:** backend + frontend base implementados. Los pedidos viven en
> `unyx-postgres`. Altosa se usa para validar catálogo/lead y para el
> write-through a Kommo **solo en el tenant Altosa (legacy)**. Los tenants
> nuevos deben operar con catálogo nativo del ERP (Fase 2), todavía pendiente.
>
> Contexto de tenancy/RLS: [`saas-fase-1.md`](./saas-fase-1.md).
> Integración Altosa: [`integracion-altosa.md`](./integracion-altosa.md).

## 1. Propiedad del dato

- El pedido nace de un Lead de Kommo; sin Lead no hay pedido.
- El ERP es dueño del pedido, sus estados, historial, snapshot comercial y
  contactos seleccionados.
- Altosa sigue siendo dueña del catálogo del tenant Altosa y valida
  producto/precio/stock actuales antes de congelar el snapshot.
- Para el tenant Altosa, el ERP no duplica el catálogo vivo: guarda IDs de
  Altosa y congela nombre, SKU, precio, IVA y cantidades del momento.
- Para tenants nuevos, el catálogo e inventario deberán ser nativos del ERP
  (Fase 2). Mientras no exista esa ruta, el buscador de productos del pedido
  sigue consultando Altosa.

## 2. Modelo de datos

Migraciones:

- `20261127120000_orders`: `Order`, `OrderItem`, `OrderStatusHistory`.
- `20261127200000_order_cancelled_status`: agrega `CANCELLED`.
- `20261127203000_order_contacts`: `Order.contacts` JSON.
- `20261204180000_order_archive`: `Order.archivedAt` e índice por empresa.

Campos principales:

- `Order`: `companyId`, `number` (`PED-0001` por empresa), `status`, `leadId`,
  snapshot de lead (`leadCode`, `leadName`, `leadStage`), snapshot de
  cliente/contacto, `delivery*`, `receiver*`, totales (`subtotal`,
  `discountTotal`, `taxTotal`, `total`), `kommoSyncedAt`, `archivedAt`,
  `createdById`, soft delete.
- `OrderItem`: IDs Altosa, SKU producto/variante, nombres, línea, imagen,
  cantidad, precio unitario, descuento %, IVA %, importes calculados y snapshot.
- `OrderStatusHistory`: `fromStatus`, `toStatus`, `changedById`,
  `changedByName`, `note`, `metadata`, `createdAt`.
- `Company.orderSequence`: secuencia atómica por empresa para el número.

Los ítems y el historial tienen `companyId` y FK compuesta con la orden; RLS
protege las tablas de pedidos.

La creación de pedidos aplica `Company.plan.limits.maxMonthlyOrders` (mes UTC).
Al alcanzar el límite responde `PLAN_LIMIT_ORDERS` y la transacción revierte la
secuencia del pedido.

## 3. Estados y transiciones

Estados:

`DRAFT`, `NEGOTIATION`, `RESERVED`, `PICKING`, `DISPATCHED`, `IN_TRANSIT`,
`DELIVERED`, `CANCELLED`.

Transiciones permitidas:

| Desde | Hacia |
|---|---|
| `DRAFT` | `NEGOTIATION`, `CANCELLED` |
| `NEGOTIATION` | `RESERVED`, `DRAFT`, `CANCELLED` |
| `RESERVED` | `PICKING`, `CANCELLED` |
| `PICKING` | `DISPATCHED`, `CANCELLED` |
| `DISPATCHED` | `IN_TRANSIT` |
| `IN_TRANSIT` | `DELIVERED` |
| `DELIVERED` | — |
| `CANCELLED` | — |

La transición inválida devuelve `422 ORDER_INVALID_TRANSITION`.

## 4. Endpoints (BFF)

| Método | Ruta | Permiso | Descripción |
|---|---|---|---|
| POST | `/api/v1/orders` | `orders.create` | Crea un borrador `DRAFT` con Lead, contactos y productos. |
| GET | `/api/v1/orders` | `orders.read` | Lista paginada; filtros `status`, `search`, `leadId`, `customerId`, `from`, `to`, `archived`. Por defecto excluye archivados; `archived=true` muestra solo archivados. |
| GET | `/api/v1/orders/:idOrNumber` | `orders.read` | Detalle por cuid, `PED-0001` o `#PED-0001`. |
| PATCH | `/api/v1/orders/:id/status` | `orders.update` | Cambia estado, valida stock/precio y registra historial. |
| PATCH | `/api/v1/orders/:id/archive` | `orders.update` | Archiva o restaura (`{ "archived": true/false }`) sin cambiar estado ni historial. |

Integraciones BFF usadas por el flujo:

- `GET /api/v1/integrations/kommo/leads/search?query=...`
- `GET /api/v1/integrations/kommo/leads/:id/contacts`
- `GET /api/v1/integrations/altosa/products` (búsqueda de catálogo)
- El backend llama internamente a Altosa para validar Lead, ítems y stock.
- En modo local, `/api/v1/integrations/altosa/products` devuelve el catálogo
  nativo (`KbProduct`); en modo Altosa devuelve el formato externo. El mapper
  del wizard soporta ambos. Los productos con stock 0 se muestran como “Sin
  stock” y no se pueden agregar.
- Si el ERP local recibe `KOMMO_UNAUTHORIZED` pero el token de Altosa es válido,
  reinicia el backend de Altosa: `tsx watch` no recarga `.env` al modificarlo.

### Fuente de stock del catálogo del wizard

El wizard de pedidos consume `GET /api/v1/integrations/altosa/products`. Según
`ALTOSA_INTEGRATION_MODE`:

- `local`: lee el catálogo nativo del ERP (`KbProductVariant.stock`). Ese stock
  no se alimenta automáticamente desde Contifico; hoy es manual y puede estar en
  cero.
- `altosa`: proxya el catálogo de Altosa Infrastructure. El stock vive en
  `especificacionesAdicionales.stock` de la variante y lo actualiza el sync de
  Contifico (`POST /api/v1/contifico/sync` en Altosa).

Meta solo alimenta el catálogo de Facebook/Instagram y Kommo solo gestiona
leads; ninguno es fuente de stock. Para el tenant Altosa, usar
`ALTOSA_INTEGRATION_MODE=altosa` y ejecutar el sync de Contifico antes de probar
el wizard. Para el catálogo nativo de nuevos tenants, el sync
Contifico → `KbProductVariant.stock` aún no está implementado.

Códigos de error relevantes:

- `ORDER_NOT_FOUND`, `ORDER_CUSTOMER_NOT_FOUND`, `ORDER_RESPONSIBLE_NOT_FOUND`
- `ORDER_LEAD_NOT_FOUND`, `ORDER_LEAD_INVALID`
- `ORDER_ITEMS_INVALID`, `ORDER_INSUFFICIENT_STOCK`
- `ORDER_INVALID_TRANSITION`, `ORDER_STATUS_CONFLICT`
- `ORDER_PRICE_CHANGED`
- `RBAC_FORBIDDEN`, `VALIDATION_ERROR`

## 5. Creación de pedido

`POST /api/v1/orders`:

1. Valida el Lead con Altosa/Kommo.
2. Valida todos los ítems en una sola llamada batch a Altosa
   (`POST /api/v1/products/validate-order`): producto/variante activos, precio,
   IVA, stock y SKU canónicos.
3. Rechaza SKU inexistente/ambiguo, producto inactivo, sin precio, sin stock o
   stock insuficiente.
4. Ignora el precio/IVA del navegador: usa el catálogo y recalcula
   descuento/impuesto/totales con `Prisma.Decimal`.
5. Guarda snapshot canónico, contactos seleccionados y entrega.
6. Crea el historial inicial `DRAFT` y devuelve el pedido.
7. Si el precio del cliente difería del catálogo, se registra
   `priceAdjusted` en el metadata del historial y se usa el precio de Altosa.

El precio negociado debe expresarse con `discountPercent`; el precio unitario
del request no es autoritativo.

## 6. Transición a RESERVED y cambios de precio

Al pasar a `RESERVED`:

- Revalida precio, IVA y stock contra Altosa.
- Si el precio/IVA cambió y `acceptPriceChanges=false`, devuelve
  `409 ORDER_PRICE_CHANGED` con ítems, total actual y total propuesto.
- El cliente puede reintentar con `acceptPriceChanges=true`; se actualizan
  ítems/totales y el historial guarda el metadata con los cambios.
- Si no hay stock, devuelve `400 ORDER_INSUFFICIENT_STOCK`.
- La actualización de estado usa compare-and-swap (`updateMany` por estado
  actual); si otra persona cambió el pedido, devuelve
  `409 ORDER_STATUS_CONFLICT`.
- Estado + historial se guardan en una transacción Prisma.

Kommo:

- Después del commit, el ERP llama a Altosa
  `POST /api/v1/kommo/leads/:id/status`.
- Altosa agrega una **nota** en el Lead; no mueve la tarjeta porque falta el
  mapeo explícito ERP → pipeline/status de Kommo.
- Es best-effort: si falla, el estado del ERP no se revierte; se registra y
  `kommoSyncedAt` queda nulo.

## 7. Frontend

- **Lista** `/operations/orders`: datos reales, tabs por estado
  (`DRAFT`, `NEGOTIATION`, `RESERVED`, `IN_PROGRESS`, `DELIVERED`, `CANCELLED`),
  búsqueda, filtro de fecha, paginación server-side y botón “Nuevo pedido”
  protegido por `orders.create`.
- **Panel “Nuevo pedido”**:
  1. Buscar/seleccionar Lead de Kommo.
  2. Seleccionar uno o varios contactos y verificar sus datos. Nombres, apellidos,
     correo y empresa son editables; el teléfono de Kommo es solo lectura. La
     empresa se guarda dentro del JSON de contactos del pedido.
  3. Buscar productos Altosa con stock y elegir una o varias variantes con sus
     cantidades desde el modal de producto.
  4. Crear el pedido; se invalida la lista y se resetean filtros.
- **Listado** `/operations/orders`: muestra responsable, grupo de estado
  (comercial, bodega, logística o finalizado), avance de preparación, fecha
  relativa y menú de acciones por fila. El tamaño de página es 10. El menú
  permite ver el detalle, abrir el lead en Kommo, copiar el enlace, archivar,
  restaurar y cancelar (con motivo) según permisos y estado. El tab
  **Archivados** consulta `archived=true`; archivar no cambia el estado ni el
  historial del pedido.
- **Detalle** `/operations/orders/[id]`:
  - Header con breadcrumb, estado, resumen de cliente/lead/responsable/fecha/
    canal/total y timeline de 8 etapas: Borrador, Negociación, Reservado,
    Pago, Preparación, Despacho, En ruta y Entregado. `Pago` es por ahora un
    paso visual pendiente: todavía no existe modelo de pagos.
  - Al abrir un pedido `DRAFT` se inicia automáticamente la negociación usando
    el endpoint de estado existente, para que el timeline muestre Borrador
    completado y Negociación activa.
  - Espacio de negociación en dos columnas:
    - Izquierda: Información comercial (solo lectura), Datos de facturación,
      Condiciones de entrega y Condiciones económicas, con estados
      Completado/Activo y acciones Expandir/Colapsar.
    - Derecha: resumen imprimible del cliente, facturación, productos,
      entrega, condiciones económicas, totales y acciones.
  - La información de facturación/entrega/económica vive **solo en el
    frontend** por ahora (`useOrderNegotiation` + `sessionStorage`). El botón
    “Reservar pedido” se habilita cuando esas secciones están completas y llama
    al endpoint real de reserva. Guardar cambios no persiste en PostgreSQL
    todavía: falta el endpoint/columnas de negociación.
  - Al pulsar “Reservar pedido” se abre un diálogo de confirmación con el
    resumen del pedido, variantes, cantidades y total; “Confirmar reserva”
    ejecuta la reserva real. Las columnas GYE/UIO quedan como `—` hasta
    conectar la asignación por bodega.
  - Si Altosa reporta cambio de precio/IVA se muestra un diálogo con el
    comparativo por SKU y totales; el usuario debe aceptar para reintentar con
    `acceptPriceChanges=true`.
  - Al quedar `RESERVED`, el detalle cambia a modo lectura y activa el flujo
    local de la etapa reservada:
    - “Registro de abonos” con total, abonos y saldo, barra de avance y lista
      de comprobantes. Permite registrar, editar y eliminar abonos desde un
      sheet lateral (monto, fecha, método, referencia, observaciones y archivo
      PDF/JPG/PNG de hasta 10 MB). Los comprobantes se guardan en el navegador.
    - “Reserva de inventario” e “Información completada” con las secciones
      colapsadas.
    - “Solicitar aprobación” abre el sheet “Solicitar preparación”: modalidad
      completa/parcial, cantidades por producto, condiciones de entrega,
      económicas y observaciones. “Enviar solicitud” marca los abonos como
      pendientes de validación.
  - La etapa siguiente “Procesando pago” se simula localmente (el pedido sigue
    `RESERVED` en PostgreSQL): badge y timeline en Pago y card “Validación de
    abonos”. Gerencia puede aprobar o rechazar abonos; el rechazo exige motivo,
    muestra el abono como “Rechazado / requiere corrección” y habilita la
    corrección y reenvío con justificación.
  - Con abonos aprobados se puede abrir “Autorizar preparación”: modalidad
    completa o parcial, cantidades por producto, facturación (pedido completo,
    solo autorizados o posterior) y observaciones. La confirmación crea una
    orden de preparación local y deja el pedido en “En preparación”, con
    autorizaciones, abonos, saldo y nuevas autorizaciones sobre las unidades
    restantes.
  - Todo el flujo de abonos/aprobación/autorización es local (`sessionStorage`);
    el backend aún no persiste pagos, validaciones ni órdenes de preparación.
    El listado sigue mostrando el estado real de PostgreSQL.
  - Para estados posteriores se mantienen las acciones reales por estado
    (preparación, despacho, en ruta, entrega y cancelación) y el historial se
    muestra en la barra de actividad inferior.
  - Imprimir/Guardar PDF usa el diálogo del navegador.
  - Pendiente: persistencia backend de la negociación, edición de productos y
    stock por bodega en el resumen.

## 8. Permisos y RLS

- Permisos: `orders.read`, `orders.create`, `orders.update`.
- El `companyId` sale del JWT/membership activa; nunca del body/query.
- Las tablas de pedidos tienen `companyId` y RLS forzado por tenant:
  `orders`, `order_items`, `order_status_history`.
- El acceso cross-tenant a un pedido devuelve 404/403.
- Los endpoints de productos/leads dependen de Altosa disponible; si Altosa no
  responde, la creación del pedido falla (fail-closed).

## 9. Despliegue y operación

1. Desplegar Altosa con los endpoints nuevos antes que el ERP:
   `POST /products/validate-order`, `GET /kommo/leads/search`,
   `GET /kommo/leads/:id/contacts`, `POST /kommo/leads/:id/status`.
2. Aplicar migraciones del ERP:
   `pnpm prisma:deploy`; luego `pnpm backfill:memberships`.
3. Configurar RLS con `DATABASE_URL_APP` y `APP_DB_PASSWORD`
   (ver `saas-fase-1.md`).
4. Verificar que `ALTOSA_API_URL`/`ALTOSA_API_KEY` del ERP apunten al Altosa
   correcto. En producción el ERP usa el tenant Altosa dedicado.
5. Local: el Altosa local debe estar actualizado y su BD con las migraciones SQL
   correspondientes; de lo contrario la validación de catálogo falla.

## 10. Pendiente

- Reserva local de stock en el ERP para evitar sobreventa entre validación y
  reserva; hoy la validación es puntual.
- Mapeo y movimiento real de la tarjeta en Kommo (hoy solo nota).
- Backend de pagos, validación de abonos, aprobaciones, órdenes de preparación
  y facturación; la UI actual los simula localmente. Mientras no existan, el
  listado no puede mostrar estados como “Procesando pago” o “Entrega parcial”.
- Acciones del menú contextual pendientes: editar pedido, duplicar pedido y
  cambiar responsable.
- Separar “Guardar borrador” de “Crear pedido” en el wizard; hoy ambas acciones
  implican crear el pedido en `DRAFT` porque no existe actualización de borrador.
- Catálogo/inventario nativo del ERP para nuevos tenants (Fase 2); hoy el
  buscador de productos del pedido usa Altosa.
- Validar stock por bodega (GYE/UIO) además del stock total.
