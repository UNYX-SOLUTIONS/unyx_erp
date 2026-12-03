# Facturación SaaS, suscripciones y pagos (Fase 1C.2)

> **Estado:** implementado el 2026-12-03. La pasarela real aún no está elegida;
> este documento define el contrato que debe cumplir cualquier proveedor
> (Payphone, Kushki, Datafast, Stripe u otro) o un workflow n8n que normalice
> sus eventos.

## 1. Modelo

- `CompanySubscription` (`company_subscriptions`): una por empresa.
  - `status`: `TRIALING`, `ACTIVE`, `PAST_DUE`, `PAUSED`, `CANCELED`.
  - Periodo actual, `trialEndsAt`, `cancelAtPeriodEnd`, `canceledAt`.
  - `provider`, `externalCustomerId`, `externalSubscriptionId`.
  - `dunningStage`, `lastPaymentAt`, `graceUntil`.
- `PlatformInvoice` (`platform_invoices`): factura de suscripción.
  - Estados `OPEN`, `PAID`, `VOID`, `OVERDUE`.
  - `dunningStage`, `lastReminderAt`, `nextRetryAt`.
- `BillingPayment` (`billing_payments`): pago conciliado.
  - Único por `provider + externalId`; estados `PENDING`, `SUCCEEDED`,
    `FAILED`, `REFUNDED`.
- `BillingWebhookEvent` (`billing_webhook_events`): idempotencia por
  `provider + eventId`, payload crudo y error.

Estas tablas son de plataforma y **no tienen RLS**. Los endpoints tenant filtran
siempre por el `companyId` del JWT.

## 2. Suscripción y facturación recurrente

- `GET /api/v1/billing/subscription` (Owner): suscripción + plan.
- `PATCH /api/v1/billing/subscription` (Owner): `{ cancelAtPeriodEnd: boolean }`.
  Cancela o reactiva la renovación; el acceso se mantiene hasta el fin del
  periodo actual.
- `GET/PATCH /api/v1/platform/companies/:id/subscription`
  (OWNER/ADMIN/BILLING): administración de estado, periodo e IDs externos.
- `POST /api/v1/platform/billing/run` (OWNER/ADMIN/BILLING): ejecuta el ciclo
  manualmente.
- `pnpm billing:run` (desarrollo) / `pnpm billing:run:prod` (usa
  `dist/scripts/billing-run.js`): mismo ciclo para cron. Recomendado: diario.
  En el contenedor de producción: `node dist/scripts/billing-run.js`.

Ciclo (`billing-run-service`):

1. Suscripciones `TRIALING/ACTIVE` con `currentPeriodEnd <= now`:
   - Si `cancelAtPeriodEnd`, pasa a `CANCELED` y no factura.
   - Si el plan tiene precio > 0 y no existe factura para el periodo, crea una
     factura `OPEN` con vencimiento `periodStart + BILLING_DUE_DAYS`.
   - Avanza el periodo un mes; el primer cobro de un trial pasa la empresa a
     `ACTIVE` y la suscripción a `ACTIVE`.
   - Los planes gratuitos solo avanzan periodo, sin factura de $0.
2. Dunning de facturas `OPEN/OVERDUE` vencidas:
   - Marca `OVERDUE`, incrementa `dunningStage` hasta 3 y envía recordatorio por
     email si la empresa tiene email.
   - Pone la suscripción en `PAST_DUE`.
   - Si `BILLING_SUSPEND_AFTER_DAYS > 0` y se supera ese plazo, suspende la
     empresa, revoca sesiones y pausa la suscripción. Por defecto está
     desactivado (`0`).

Variables:

```env
BILLING_DUE_DAYS=7
BILLING_REMINDER_DAYS=3
BILLING_SUSPEND_AFTER_DAYS=0
BILLING_WEBHOOK_SECRET=secreto_de_16_o_mas_caracteres
```

## 3. Webhook de pagos

Endpoint público (sin JWT, fuera del contexto tenant):

```http
POST /api/v1/billing/webhooks/:provider
Content-Type: application/json
x-unyx-signature: <hex HMAC-SHA256 del body crudo>
```

- `provider`: `[a-z0-9_-]{2,40}`. Ej. `payphone`, `kushki`, `n8n`.
- Firma: `hex(HMAC_SHA256(rawBody, BILLING_WEBHOOK_SECRET))`. Se valida contra
  los bytes exactos recibidos.
- Si `BILLING_WEBHOOK_SECRET` no está configurado, responde `503`.
- Si la firma falta o no coincide, responde `401`.

Payload normalizado:

```json
{
  "eventId": "evt_123",
  "type": "payment.succeeded",
  "invoiceId": "cm...",
  "invoiceNumber": "INV-UNYX-DEMO-000001-ABCDEF12",
  "externalPaymentId": "pay_456",
  "amount": 49,
  "currency": "USD",
  "paidAt": "2026-12-03T15:00:00Z"
}
```

Para `payment.failed` se permite además `failureReason`.

Reglas:

- Se requiere `invoiceId` o `invoiceNumber`.
- `payment.succeeded` valida que `amount` coincida con el total (tolerancia
  $0.01). Si la factura ya está pagada con otro `externalPaymentId`, responde
  `409`.
- `payment.succeeded` marca la factura `PAID`, registra `BillingPayment` y pone
  la suscripción `ACTIVE` (salvo que esté `CANCELED`).
- `payment.failed` registra el intento y deja la suscripción `PAST_DUE`; si la
  factura ya estaba pagada, el evento se ignora.
- Idempotencia por `provider + eventId`; un evento ya procesado responde
  `{ received: true, duplicate: true }`.
- Los pagos se deduplican por `provider + externalPaymentId`.
- Cada evento queda auditado en `audit_logs` de la empresa.

### Ejemplo de firma (Node)

```ts
import crypto from 'node:crypto';

const rawBody = JSON.stringify(payload);
const signature = crypto
  .createHmac('sha256', process.env.BILLING_WEBHOOK_SECRET!)
  .update(rawBody)
  .digest('hex');
// enviar rawBody exactamente igual y header x-unyx-signature
```

### Conectar un proveedor

El adaptador del proveedor debe:

1. Escuchar su webhook/evento de pago.
2. Normalizarlo al payload de arriba.
3. Firmarlo con `BILLING_WEBHOOK_SECRET`.
4. Enviarlo al endpoint del ERP (o hacerlo desde n8n).
5. Opcional: guardar `externalSubscriptionId` en la suscripción desde la consola
   de plataforma.

El checkout/redirect del proveedor y la conciliación de reembolsos quedan para
la Fase 1C.3.
