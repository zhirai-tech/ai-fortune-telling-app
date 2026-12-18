import { readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { createIChingService, type IChingService } from '../../apps/api/src/iching-service.js';
import { HexagramDataError } from '../../modules/iching/engine/errors.js';
import { inputForValues } from '../helpers/faces.js';

type JsonRecord = Record<string, unknown>;

interface ApiResult {
  status: number;
  body: JsonRecord;
  headers: Headers;
}

interface CastData {
  input: { throws: string[][] };
  normalizedInput: string;
  values: number[];
  primary: { id: number; binary: string };
  changingLines: number[];
  relating: { id: number; binary: string };
  lines: Array<{ position: number; faces: string[]; value: number }>;
}

let server: Server;
let baseUrl = '';

async function startServer(
  app: ReturnType<typeof createApp>,
): Promise<{ server: Server; baseUrl: string }> {
  const instance = createServer(app);
  await new Promise<void>((resolve) => {
    instance.listen(0, '127.0.0.1', () => resolve());
  });
  const address = instance.address() as AddressInfo | string | null;
  if (!address || typeof address === 'string') throw new Error('Server did not bind to a port');
  return { server: instance, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function closeServer(instance: Server): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    instance.close((error) => (error ? reject(error) : resolve()));
  });
}

async function request(
  path: string,
  options: { method?: string; body?: unknown; rawBody?: string } = {},
  root = baseUrl,
): Promise<ApiResult> {
  const method = options.method ?? 'GET';
  const payload =
    options.rawBody !== undefined
      ? options.rawBody
      : options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined;
  const response = await fetch(`${root}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: payload,
  });
  const text = await response.text();
  const body = text ? (JSON.parse(text) as JsonRecord) : {};
  return { status: response.status, body, headers: response.headers };
}

function errorCode(result: ApiResult): string | undefined {
  const error = result.body.error;
  if (!error || typeof error !== 'object') return undefined;
  return (error as { code?: string }).code;
}

function castData(result: ApiResult): CastData {
  return result.body.data as unknown as CastData;
}

beforeAll(async () => {
  const app = createApp();
  ({ server, baseUrl } = await startServer(app));
});

afterAll(async () => {
  await closeServer(server);
});

describe('I Ching HTTP API', () => {
  it('returns versioned health without database access', async () => {
    const result = await request('/api/health');
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      ok: true,
      status: 'ok',
      service: 'yijing-agent',
      version: '0.1.0',
      stage: 'stage-2c',
      datasetVersion: '1.0.0',
    });
  });

  it('casts all-old-yin, all-old-yang, stable yang and stable yin vectors', async () => {
    const cases: Array<{
      values: number[];
      primary: string;
      relating: string;
      changing: number[];
    }> = [
      {
        values: [6, 6, 6, 6, 6, 6],
        primary: '000000',
        relating: '111111',
        changing: [1, 2, 3, 4, 5, 6],
      },
      {
        values: [9, 9, 9, 9, 9, 9],
        primary: '111111',
        relating: '000000',
        changing: [1, 2, 3, 4, 5, 6],
      },
      { values: [7, 7, 7, 7, 7, 7], primary: '111111', relating: '111111', changing: [] },
      { values: [8, 8, 8, 8, 8, 8], primary: '000000', relating: '000000', changing: [] },
    ];
    for (const item of cases) {
      const result = await request('/api/iching/cast', {
        method: 'POST',
        body: { throws: inputForValues(item.values as never) },
      });
      expect(result.status).toBe(200);
      const data = castData(result);
      expect(data.values).toEqual(item.values);
      expect(data.primary.binary).toBe(item.primary);
      expect(data.relating.binary).toBe(item.relating);
      expect(data.changingLines).toEqual(item.changing);
    }
  });

  it('returns identical results for the same input', async () => {
    const body = { throws: inputForValues([6, 7, 8, 9, 6, 7]) };
    const first = await request('/api/iching/cast', { method: 'POST', body });
    const second = await request('/api/iching/cast', { method: 'POST', body });
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(first.body).toEqual(second.body);
    expect(castData(first).primary.binary).toBe('101010');
    expect(castData(first).relating.binary).toBe('110011');
  });

  it('returns 18 real faces from random casts and replays them deterministically', async () => {
    for (let i = 0; i < 12; i += 1) {
      const random = await request('/api/iching/cast/random', { method: 'POST', body: {} });
      expect(random.status).toBe(200);
      const data = castData(random);
      expect(data.input.throws).toHaveLength(6);
      for (const group of data.input.throws) {
        expect(group).toHaveLength(3);
        for (const face of group) expect(face === 'back' || face === 'front').toBe(true);
      }

      const replay = await request('/api/iching/cast', {
        method: 'POST',
        body: { throws: data.input.throws },
      });
      expect(replay.status).toBe(200);
      expect(castData(replay)).toEqual(data);
    }
  });

  it('does not use a seeded test source in the production random route', () => {
    const source = readFileSync('apps/api/src/routes/iching.ts', 'utf8');
    expect(source).toContain('generateRandomCastInput');
    expect(source).not.toContain('Seeded');
    expect(source).not.toContain('mulberry');
  });

  it('rejects empty bodies, invalid JSON and malformed request bodies', async () => {
    const empty = await request('/api/iching/cast', { method: 'POST' });
    expect(empty.status).toBe(400);
    expect(errorCode(empty)).toBe('INVALID_REQUEST_BODY');

    const invalidJson = await request('/api/iching/cast', { method: 'POST', rawBody: '{bad' });
    expect(invalidJson.status).toBe(400);
    expect(errorCode(invalidJson)).toBe('INVALID_JSON');

    const noThrows = await request('/api/iching/cast', { method: 'POST', body: {} });
    expect(noThrows.status).toBe(400);
    expect(errorCode(noThrows)).toBe('INVALID_REQUEST_BODY');

    const extraField = await request('/api/iching/cast', {
      method: 'POST',
      body: { throws: inputForValues([7, 7, 7, 7, 7, 7]), extra: true },
    });
    expect(extraField.status).toBe(400);
    expect(errorCode(extraField)).toBe('INVALID_REQUEST_BODY');

    const directArray = await request('/api/iching/cast', {
      method: 'POST',
      body: inputForValues([7, 7, 7, 7, 7, 7]),
    });
    expect(directArray.status).toBe(400);
    expect(errorCode(directArray)).toBe('INVALID_REQUEST_BODY');
  });

  it('rejects wrong group and coin counts', async () => {
    const fiveGroups = await request('/api/iching/cast', {
      method: 'POST',
      body: { throws: inputForValues([7, 7, 7, 7, 7, 7]).slice(0, 5) },
    });
    expect(fiveGroups.status).toBe(400);
    expect(errorCode(fiveGroups)).toBe('INVALID_CAST_LENGTH');

    const sevenGroups = await request('/api/iching/cast', {
      method: 'POST',
      body: { throws: [...inputForValues([7, 7, 7, 7, 7, 7]), ['back', 'back', 'back']] },
    });
    expect(sevenGroups.status).toBe(400);
    expect(errorCode(sevenGroups)).toBe('INVALID_CAST_LENGTH');

    const twoCoins = await request('/api/iching/cast', {
      method: 'POST',
      body: {
        throws: [
          ['back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
        ],
      },
    });
    expect(twoCoins.status).toBe(400);
    expect(errorCode(twoCoins)).toBe('INVALID_THROW');

    const invalidFace = await request('/api/iching/cast', {
      method: 'POST',
      body: {
        throws: [
          ['heads', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
          ['back', 'back', 'back'],
        ],
      },
    });
    expect(invalidFace.status).toBe(400);
    expect(errorCode(invalidFace)).toBe('INVALID_COIN_FACE');
  });

  it('returns 404 and 405 for unknown routes and unsupported methods', async () => {
    const unknown = await request('/api/not-found');
    expect(unknown.status).toBe(404);
    expect(errorCode(unknown)).toBe('NOT_FOUND');

    const getCast = await request('/api/iching/cast');
    expect(getCast.status).toBe(405);
    expect(getCast.headers.get('allow')).toBe('POST');
    expect(errorCode(getCast)).toBe('METHOD_NOT_ALLOWED');

    const postHealth = await request('/api/health', { method: 'POST' });
    expect(postHealth.status).toBe(405);
    expect(postHealth.headers.get('allow')).toBe('GET');
    expect(errorCode(postHealth)).toBe('METHOD_NOT_ALLOWED');
  });

  it('rejects oversized request bodies', async () => {
    const huge = 'x'.repeat(20000);
    const result = await request('/api/iching/cast', {
      method: 'POST',
      body: { throws: huge },
    });
    expect(result.status).toBe(413);
    expect(errorCode(result)).toBe('PAYLOAD_TOO_LARGE');
  });

  it('maps a hexagram data failure to a 500 without exposing internals', async () => {
    const fake: IChingService = {
      ...createIChingService(),
      engine: {
        cast() {
          throw new HexagramDataError('HEXAGRAM_NOT_FOUND', 'missing hexagram');
        },
      },
    };
    const fakeApp = createApp({ iching: fake });
    const { server: fakeServer, baseUrl: fakeBaseUrl } = await startServer(fakeApp);
    try {
      const result = await request(
        '/api/iching/cast',
        { method: 'POST', body: { throws: inputForValues([7, 7, 7, 7, 7, 7]) } },
        fakeBaseUrl,
      );
      expect(result.status).toBe(500);
      expect(errorCode(result)).toBe('CAST_DATA_ERROR');
      expect(JSON.stringify(result.body)).not.toContain('stack');
      expect(JSON.stringify(result.body)).not.toContain('E:\\\\');
    } finally {
      await closeServer(fakeServer);
    }
  });
});
