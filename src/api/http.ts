import { z } from 'zod';

export class NetworkError extends Error {
  readonly url: string;

  constructor(message: string, options?: { url?: string; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = 'NetworkError';
    this.url = options?.url ?? '';
  }
}

export class HttpError extends Error {
  readonly status: number;
  readonly url: string;

  constructor(status: number, url: string, options?: { cause?: unknown }) {
    super(`HTTP ${status} für ${url}`, { cause: options?.cause });
    this.name = 'HttpError';
    this.status = status;
    this.url = url;
  }
}

export class DataFormatError extends Error {
  readonly url: string;

  constructor(message: string, options?: { url?: string; cause?: unknown }) {
    super(message, { cause: options?.cause });
    this.name = 'DataFormatError';
    this.url = options?.url ?? '';
  }
}

/** Timeout-Fehler; zugleich ein `NetworkError`, damit Aufrufer beides abfangen können. */
export class TimeoutError extends NetworkError {
  constructor(url: string, timeoutMs: number) {
    super(`Zeitüberschreitung nach ${timeoutMs} ms für ${url}`, { url });
    this.name = 'TimeoutError';
  }
}

export interface FetchJsonOptions {
  signal?: AbortSignal;
  /** Standard: 15.000 ms. */
  timeoutMs?: number;
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}

function abortError(): Error {
  if (typeof DOMException !== 'undefined') {
    return new DOMException('Abgebrochen', 'AbortError');
  }
  const error = new Error('Abgebrochen');
  error.name = 'AbortError';
  return error;
}

/**
 * Holt JSON und validiert es mit einem Zod-Schema.
 *
 * - Externer Abbruch (`signal`) wirft den `AbortError` unverändert weiter.
 * - Timeout (eigener, mit dem externen Signal kombinierter AbortController)
 *   wirft einen `TimeoutError`.
 * - Nicht-2xx wirft `HttpError`, Zod-/JSON-Fehler `DataFormatError`,
 *   sonstige Netzwerkfehler `NetworkError`.
 */
export async function fetchJson<T>(
  url: string,
  schema: z.ZodType<T>,
  options: FetchJsonOptions = {},
): Promise<T> {
  const { signal: externalSignal, timeoutMs = 15_000 } = options;

  if (externalSignal?.aborted) {
    throw externalSignal.reason ?? abortError();
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  externalSignal?.addEventListener('abort', onExternalAbort, { once: true });

  try {
    let response: Response;
    try {
      response = await fetch(url, { signal: controller.signal });
    } catch (error) {
      if (externalSignal?.aborted) {
        throw externalSignal.reason ?? abortError();
      }
      if (timedOut) {
        throw new TimeoutError(url, timeoutMs);
      }
      if (isAbortError(error)) {
        throw error;
      }
      throw new NetworkError(`Netzwerkfehler für ${url}`, { url, cause: error });
    }

    if (!response.ok) {
      throw new HttpError(response.status, url);
    }

    let data: unknown;
    try {
      data = await response.json();
    } catch (error) {
      throw new DataFormatError(`Antwort für ${url} ist kein gültiges JSON`, {
        url,
        cause: error,
      });
    }

    const parsed = schema.safeParse(data);
    if (!parsed.success) {
      throw new DataFormatError(`Antwort für ${url} entspricht nicht dem erwarteten Format`, {
        url,
        cause: parsed.error,
      });
    }
    return parsed.data;
  } finally {
    clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}
