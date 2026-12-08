// frontend/src/features/orders/utils/errors.ts

import type { AxiosError } from 'axios';
import type { ApiErrorBody } from '@/types/api-types';
import type { OrderPriceChangedDetails } from '../types/order-api.types';

const FRIENDLY_INTEGRATION_MESSAGES: Record<string, string> = {
  ALTOSA_NOT_CONFIGURED: 'La integración con Altosa no está configurada.',
  ALTOSA_API_UNAUTHORIZED:
    'La clave entre el ERP y Altosa no coincide. Revisa ALTOSA_API_KEY.',
  ALTOSA_UNREACHABLE: 'No se pudo conectar con Altosa.',
  ALTOSA_TIMEOUT: 'Altosa tardó demasiado en responder.',
  ALTOSA_API_NOT_FOUND:
    'La integración de Kommo no está disponible. Revisa el despliegue de Altosa.',
  KOMMO_NOT_CONFIGURED: 'Kommo no está configurado en Altosa.',
  KOMMO_UNAUTHORIZED: 'Altosa no tiene permisos para operar con Kommo.',
  KOMMO_TIMEOUT: 'Kommo tardó demasiado en responder.',
  KOMMO_UNREACHABLE: 'No se pudo conectar con Kommo.',
};

export function extractPriceChangeDetails(
  error: unknown
): OrderPriceChangedDetails | null {
  const axiosError = error as AxiosError<ApiErrorBody>;
  if (axiosError.response?.status !== 409) {
    return null;
  }
  const body = axiosError.response.data;
  if (body?.code !== 'ORDER_PRICE_CHANGED') {
    return null;
  }
  const details = body.details as Partial<OrderPriceChangedDetails> | undefined;
  if (!details || !Array.isArray(details.items)) {
    return null;
  }
  return details as OrderPriceChangedDetails;
}

export function getOrderErrorMessage(error: unknown, fallback: string): string {
  const axiosError = error as AxiosError<ApiErrorBody>;
  const status = axiosError.response?.status;
  const data = axiosError.response?.data;

  if (!status) {
    return 'No se pudo conectar con el servidor.';
  }

  if (data?.code && FRIENDLY_INTEGRATION_MESSAGES[data.code]) {
    return FRIENDLY_INTEGRATION_MESSAGES[data.code];
  }

  if (status >= 500) {
    return fallback;
  }

  return data?.message ?? fallback;
}
