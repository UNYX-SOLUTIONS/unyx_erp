import { env } from '../../config/env';
import { ApiError } from '../../utils/api-error';
import type { PaginationMeta } from '../../utils/pagination';

interface AltosaResponseBody<T> {
  success: boolean;
  data: T;
  meta?: PaginationMeta;
  message?: string;
  code?: string;
  details?: unknown;
}

const TIMEOUT_MS = 10_000;

function requireApiKey(): string {
  if (!env.ALTOSA_API_KEY) {
    throw new ApiError(
      503,
      'La integración con Altosa no está configurada (falta ALTOSA_API_KEY).',
      'ALTOSA_NOT_CONFIGURED'
    );
  }
  return env.ALTOSA_API_KEY;
}

/**
 * Cliente HTTP hacia el API interno de Altosa (servicio-a-servicio).
 * Nunca se expone al frontend: el navegador solo habla con el ERP.
 */
export async function altosaRequest<T>(
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  options?: {
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
    timeoutMs?: number;
  }
): Promise<{ data: T; meta?: PaginationMeta }> {
  const apiKey = requireApiKey();

  const url = new URL(path, env.ALTOSA_API_URL);
  if (options?.query) {
    for (const [key, value] of Object.entries(options.query)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options?.timeoutMs ?? TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      method,
      headers: {
        'x-api-key': apiKey,
        ...(options?.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      ...(options?.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => null)) as AltosaResponseBody<T> | null;

    if (!response.ok || !body?.success) {
      const message =
        body?.message ?? `El API de Altosa respondió con estado ${response.status}.`;
      const code = body?.code ?? 'ALTOSA_API_ERROR';
      const preserveStatus =
        code.startsWith('META_') ||
        response.status === 400 ||
        response.status === 404 ||
        response.status === 409 ||
        response.status === 422 ||
        response.status === 503;

      throw new ApiError(
        preserveStatus && response.status >= 400 ? response.status : 502,
        message,
        code,
        body?.details
      );
    }

    return { data: body.data, meta: body.meta };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(504, 'Tiempo de espera agotado consultando Altosa.', 'ALTOSA_TIMEOUT');
    }
    throw new ApiError(502, 'No se pudo conectar con el API de Altosa.', 'ALTOSA_UNREACHABLE');
  } finally {
    clearTimeout(timeout);
  }
}

export async function altosaGet<T>(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
  options?: { timeoutMs?: number }
): Promise<{ data: T; meta?: PaginationMeta }> {
  return altosaRequest<T>('GET', path, { query, ...options });
}

/**
 * Igual que altosaGet, pero para respuestas de texto/CSV (feed de Meta).
 */
export async function altosaGetText(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
  options?: { timeoutMs?: number }
): Promise<string> {
  const response = await altosaGetTextResponse(path, query, options);
  return response.text;
}

export async function altosaGetTextResponse(
  path: string,
  query?: Record<string, string | number | boolean | undefined>,
  options?: { timeoutMs?: number }
): Promise<{ text: string; headers: Headers }> {
  const apiKey = requireApiKey();
  const url = new URL(path, env.ALTOSA_API_URL);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), options?.timeoutMs ?? 30_000);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: { 'x-api-key': apiKey },
      signal: controller.signal,
    });
    const text = await response.text();
    if (!response.ok) {
      let message = `El API de Altosa respondió con estado ${response.status}.`;
      try {
        const body = JSON.parse(text) as { message?: string };
        message = body.message ?? message;
      } catch {
        // Respuesta no JSON; se usa el mensaje genérico.
      }
      throw new ApiError(
        response.status === 401 || response.status === 503 ? response.status : 502,
        message,
        'ALTOSA_FEED_ERROR'
      );
    }
    return { text, headers: response.headers };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(504, 'Tiempo de espera agotado consultando el feed de Altosa.', 'ALTOSA_TIMEOUT');
    }
    throw new ApiError(502, 'No se pudo conectar con el feed de Altosa.', 'ALTOSA_UNREACHABLE');
  } finally {
    clearTimeout(timeout);
  }
}

export interface AltosaUploadFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

/**
 * Subida multipart hacia altosa-api (por ejemplo, imágenes de variantes).
 * Sigue la misma política de seguridad: solo desde el backend del ERP.
 */
export async function altosaUpload<T>(
  path: string,
  file: AltosaUploadFile
): Promise<{ data: T }> {
  const apiKey = requireApiKey();

  const url = new URL(path, env.ALTOSA_API_URL);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const formData = new FormData();
    formData.append(
      'file',
      new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }),
      file.originalname
    );

    const response = await fetch(url, {
      method: 'POST',
      headers: { 'x-api-key': apiKey },
      body: formData,
      signal: controller.signal,
    });

    const body = (await response.json().catch(() => null)) as AltosaResponseBody<T> | null;

    if (!response.ok || !body?.success) {
      throw new ApiError(
        502,
        body?.message ?? `El API de Altosa respondió con estado ${response.status}.`,
        'ALTOSA_API_ERROR'
      );
    }

    return { data: body.data };
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(504, 'Tiempo de espera agotado subiendo el archivo a Altosa.', 'ALTOSA_TIMEOUT');
    }
    throw new ApiError(502, 'No se pudo conectar con el API de Altosa.', 'ALTOSA_UNREACHABLE');
  } finally {
    clearTimeout(timeout);
  }
}
