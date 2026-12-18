import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { loadDataset } from '../../modules/iching/knowledge/load.js';

type JsonRecord = Record<string, unknown>;

interface ApiResult {
  status: number;
  body: JsonRecord;
  headers: Headers;
}

let server: Server;
let baseUrl = '';
const dataset = loadDataset();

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

async function request(path: string): Promise<ApiResult> {
  const response = await fetch(`${baseUrl}${path}`);
  const text = await response.text();
  const body = text ? (JSON.parse(text) as JsonRecord) : {};
  return { status: response.status, body, headers: response.headers };
}

function errorCode(result: ApiResult): string | undefined {
  const error = result.body.error;
  if (!error || typeof error !== 'object') return undefined;
  return (error as { code?: string }).code;
}

beforeAll(async () => {
  ({ server, baseUrl } = await startServer(createApp()));
});

afterAll(async () => {
  await closeServer(server);
});

describe('I Ching knowledge HTTP API', () => {
  it('returns a complete hexagram record', async () => {
    const result = await request('/api/iching/hexagrams/1');
    expect(result.status).toBe(200);
    const data = result.body.data as JsonRecord;
    expect(data.hexagramId).toBe(1);
    expect(data.hexagramName).toBe('乾为天');
    expect(data.binary).toBe('111111');
    const judgment = data.judgment as JsonRecord;
    expect(judgment.text).toBe(dataset.hexagramsZh[0]?.judgment);
    expect((data.lines as unknown[]).length).toBe(6);
    const commentary = data.commentary as JsonRecord;
    expect((commentary.wenyan as JsonRecord).available).toBe(true);
  });

  it('returns texts with explicit missing-content status', async () => {
    const result = await request('/api/iching/hexagrams/3/texts');
    expect(result.status).toBe(200);
    const data = result.body.data as JsonRecord;
    expect(data.datasetVersion).toBe('1.0.0');
    expect(data.hexagramId).toBe(3);
    const texts = data.texts as Array<JsonRecord>;
    const wenyan = texts.find((text) => text.language === 'zh' && text.contentType === 'wenyan');
    expect(wenyan?.available).toBe(false);
    expect(wenyan?.text).toBeNull();
  });

  it('returns a line and the unverified English line', async () => {
    const zh = await request('/api/iching/hexagrams/10/lines/1');
    expect(zh.status).toBe(200);
    const zhData = zh.body.data as JsonRecord;
    expect(zhData.position).toBe(1);
    expect(zhData.language).toBe('zh');
    expect(zhData.text).toBe(dataset.hexagramsZh.find((item) => item.id === 10)?.lines[0]);

    const en = await request('/api/iching/hexagrams/10/lines/1?lang=en');
    expect(en.status).toBe(200);
    const enData = en.body.data as JsonRecord;
    expect(enData.language).toBe('en');
    expect(enData.verificationStatus).toBe('UNVERIFIED');
  });

  it('queries by name and reports ambiguity', async () => {
    const full = await request(`/api/iching/hexagrams?name=${encodeURIComponent('乾为天')}`);
    expect(full.status).toBe(200);
    expect((full.body.data as JsonRecord).hexagramId).toBe(1);

    const short = await request(`/api/iching/hexagrams?name=${encodeURIComponent('乾')}`);
    expect(short.status).toBe(200);
    expect((short.body.data as JsonRecord).hexagramId).toBe(1);

    const ambiguous = await request(`/api/iching/hexagrams?name=${encodeURIComponent('天')}`);
    expect(ambiguous.status).toBe(409);
    expect(errorCode(ambiguous)).toBe('AMBIGUOUS_HEXAGRAM_NAME');
    const details = (ambiguous.body.error as JsonRecord).details as unknown[];
    expect(details.length).toBeGreaterThan(1);

    const missing = await request(`/api/iching/hexagrams?name=${encodeURIComponent('不存在')}`);
    expect(missing.status).toBe(404);
    expect(errorCode(missing)).toBe('HEXAGRAM_NOT_FOUND');

    const empty = await request('/api/iching/hexagrams?name=');
    expect(empty.status).toBe(400);
    expect(errorCode(empty)).toBe('INVALID_QUERY');
  });

  it('rejects invalid IDs, positions, languages and unknown paths', async () => {
    const missingId = await request('/api/iching/hexagrams/999');
    expect(missingId.status).toBe(404);
    expect(errorCode(missingId)).toBe('HEXAGRAM_NOT_FOUND');

    const invalidId = await request('/api/iching/hexagrams/abc');
    expect(invalidId.status).toBe(400);
    expect(errorCode(invalidId)).toBe('INVALID_HEXAGRAM_ID');

    const invalidPosition = await request('/api/iching/hexagrams/1/lines/7');
    expect(invalidPosition.status).toBe(400);
    expect(errorCode(invalidPosition)).toBe('INVALID_LINE_POSITION');

    const zeroPosition = await request('/api/iching/hexagrams/1/lines/0');
    expect(zeroPosition.status).toBe(400);
    expect(errorCode(zeroPosition)).toBe('INVALID_LINE_POSITION');

    const invalidLanguage = await request('/api/iching/hexagrams/1/lines/1?lang=fr');
    expect(invalidLanguage.status).toBe(400);
    expect(errorCode(invalidLanguage)).toBe('INVALID_LANGUAGE');

    const unknown = await request('/api/iching/hexagrams/1/unknown');
    expect(unknown.status).toBe(404);
    expect(errorCode(unknown)).toBe('NOT_FOUND');
  });

  it('keeps knowledge routes GET-only', async () => {
    const postById = await fetch(`${baseUrl}/api/iching/hexagrams/1`, { method: 'POST' });
    expect(postById.status).toBe(405);
    expect(postById.headers.get('allow')).toBe('GET');

    const postList = await fetch(`${baseUrl}/api/iching/hexagrams`, { method: 'POST' });
    expect(postList.status).toBe(405);
    expect(postList.headers.get('allow')).toBe('GET');
  });

  it('does not alter the Stage 2C cast endpoint', async () => {
    const throws = [
      ['back', 'back', 'back'],
      ['back', 'back', 'back'],
      ['back', 'back', 'back'],
      ['back', 'back', 'back'],
      ['back', 'back', 'back'],
      ['back', 'back', 'back'],
    ];
    const response = await fetch(`${baseUrl}/api/iching/cast`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ throws }),
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as JsonRecord;
    expect((body.data as JsonRecord).primary).toEqual({ id: 2, binary: '000000' });
  });
});
