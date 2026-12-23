import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { server } from '../test/server';
import { DataFormatError, fetchJson, HttpError, NetworkError, TimeoutError } from './http';

const schema = z.object({ value: z.number() }).passthrough();
const URL_ = 'https://example.test/data';

describe('fetchJson', () => {
  it('liefert validierte Daten bei Erfolg', async () => {
    server.use(http.get(URL_, () => HttpResponse.json({ value: 42, extra: 'ok' })));
    await expect(fetchJson(URL_, schema)).resolves.toEqual({ value: 42, extra: 'ok' });
  });

  it('wirft HttpError bei Nicht-2xx', async () => {
    server.use(http.get(URL_, () => HttpResponse.json({ error: 'x' }, { status: 500 })));
    const error = await fetchJson(URL_, schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(HttpError);
    expect((error as HttpError).status).toBe(500);
    expect((error as HttpError).url).toBe(URL_);
  });

  it('wirft DataFormatError bei Zod-Fehler', async () => {
    server.use(http.get(URL_, () => HttpResponse.json({ value: 'nicht-zahl' })));
    await expect(fetchJson(URL_, schema)).rejects.toBeInstanceOf(DataFormatError);
  });

  it('wirft DataFormatError bei ungültigem JSON', async () => {
    server.use(http.get(URL_, () => new HttpResponse('{kein-json', { status: 200 })));
    await expect(fetchJson(URL_, schema)).rejects.toBeInstanceOf(DataFormatError);
  });

  it('wirft NetworkError bei Netzwerkfehler', async () => {
    server.use(http.get(URL_, () => HttpResponse.error()));
    const error = await fetchJson(URL_, schema).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(NetworkError);
    expect(error).not.toBeInstanceOf(TimeoutError);
  });

  it('wirft TimeoutError bei Zeitüberschreitung', async () => {
    server.use(
      http.get(URL_, async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return HttpResponse.json({ value: 1 });
      }),
    );
    const error = await fetchJson(URL_, schema, { timeoutMs: 10 }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(TimeoutError);
    expect(error).toBeInstanceOf(NetworkError);
  });

  it('wirft externen AbortError unverändert weiter', async () => {
    server.use(http.get(URL_, () => HttpResponse.json({ value: 1 })));
    const controller = new AbortController();
    controller.abort();
    const error = await fetchJson(URL_, schema, { signal: controller.signal }).catch(
      (e: unknown) => e,
    );
    expect((error as Error).name).toBe('AbortError');
    expect(error).not.toBeInstanceOf(NetworkError);
  });

  it('bricht bei Abbruch während des Abrufs ab', async () => {
    server.use(
      http.get(URL_, async () => {
        await new Promise((resolve) => setTimeout(resolve, 200));
        return HttpResponse.json({ value: 1 });
      }),
    );
    const controller = new AbortController();
    const promise = fetchJson(URL_, schema, { signal: controller.signal, timeoutMs: 10_000 });
    setTimeout(() => controller.abort(), 20);
    const error = await promise.catch((e: unknown) => e);
    expect((error as Error).name).toBe('AbortError');
  });
});
