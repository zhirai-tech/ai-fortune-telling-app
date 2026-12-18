import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../../apps/api/src/app.js';
import { createIChingService } from '../../apps/api/src/iching-service.js';
import { InterpretationError } from '../../modules/iching/agent/errors.js';
import type {
  InterpretationResult,
  InterpretationService,
} from '../../modules/iching/agent/types.js';

type JsonRecord = Record<string, unknown>;

interface ApiResult {
  status: number;
  body: JsonRecord;
  headers: Headers;
}

let server: Server;
let baseUrl = '';

async function startServer(
  app: ReturnType<typeof createApp>,
): Promise<{ server: Server; baseUrl: string }> {
  const instance = createServer(app);
  await new Promise<void>((resolve) => instance.listen(0, '127.0.0.1', () => resolve()));
  const address = instance.address() as AddressInfo | string | null;
  if (!address || typeof address === 'string') throw new Error('Server did not bind');
  return { server: instance, baseUrl: `http://127.0.0.1:${address.port}` };
}

async function closeServer(instance: Server): Promise<void> {
  await new Promise<void>((resolve, reject) =>
    instance.close((error) => (error ? reject(error) : resolve())),
  );
}

async function request(
  path: string,
  options: { method?: string; body?: unknown } = {},
  root = baseUrl,
): Promise<ApiResult> {
  const response = await fetch(`${root}${path}`, {
    method: options.method ?? 'GET',
    headers: { 'content-type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  return {
    status: response.status,
    body: text ? (JSON.parse(text) as JsonRecord) : {},
    headers: response.headers,
  };
}

function errorCode(result: ApiResult): string | undefined {
  const error = result.body.error;
  if (!error || typeof error !== 'object') return undefined;
  return (error as { code?: string }).code;
}

const validThrows = [
  ['back', 'back', 'back'],
  ['back', 'back', 'back'],
  ['back', 'back', 'back'],
  ['back', 'back', 'back'],
  ['back', 'back', 'back'],
  ['back', 'back', 'back'],
];

beforeAll(async () => {
  ({ server, baseUrl } = await startServer(createApp()));
});

afterAll(async () => {
  await closeServer(server);
});

describe('interpretation HTTP API', () => {
  it('returns a clear 503 when local models are not configured', async () => {
    const result = await request('/api/iching/interpret', {
      method: 'POST',
      body: { question: '我该如何选择？', throws: validThrows, model: '3b' },
    });
    expect(result.status).toBe(503);
    expect(errorCode(result)).toBe('MODEL_NOT_CONFIGURED');
  });

  it('rejects malformed interpretation requests before model invocation', async () => {
    const badQuestion = await request('/api/iching/interpret', {
      method: 'POST',
      body: { question: '   ', throws: validThrows, model: '3b' },
    });
    expect(badQuestion.status).toBe(400);
    expect(errorCode(badQuestion)).toBe('INVALID_REQUEST_BODY');

    const badModel = await request('/api/iching/interpret', {
      method: 'POST',
      body: { question: '问题', throws: validThrows, model: '1b' },
    });
    expect(badModel.status).toBe(400);
    expect(errorCode(badModel)).toBe('INVALID_REQUEST_BODY');

    const badThrows = await request('/api/iching/interpret', {
      method: 'POST',
      body: { question: '问题', throws: [], model: '3b' },
    });
    expect(badThrows.status).toBe(400);
    expect(errorCode(badThrows)).toBe('INVALID_CAST_LENGTH');

    const extra = await request('/api/iching/interpret', {
      method: 'POST',
      body: { question: '问题', throws: validThrows, model: '3b', extra: true },
    });
    expect(extra.status).toBe(400);
    expect(errorCode(extra)).toBe('INVALID_REQUEST_BODY');
  });

  it('returns the structured interpretation for an injected service', async () => {
    const fakeResult = {
      hexagram: { primary: { id: 2, name: '坤为地', binary: '000000' } },
      classicalTexts: [],
      interpretation: {
        plainExplanation: '解释',
        questionAnalysis: '分析',
        advice: '建议',
        limitations: [],
      },
      model: { requested: '3b', modelId: 'qwen2.5:3b', actualModel: 'qwen2.5:3b', elapsedMs: 1 },
      validation: {
        jsonValid: true,
        quoteCheck: 'pass',
        unsupportedQuotes: [],
        ignoredFields: [],
        invalidHexagramMentions: [],
        invalidLineMentions: [],
      },
      sourceSummary: { datasetVersion: '1.0.0', selectedTextCount: 0, verificationStatuses: [] },
      question: '问题',
      disclaimer: 'disclaimer',
    } as unknown as InterpretationResult;
    const fake: InterpretationService = {
      async interpret() {
        return fakeResult;
      },
    };
    const base = createIChingService();
    const fakeApp = createApp({ iching: { ...base, interpretation: fake } });
    const { server: fakeServer, baseUrl: fakeBaseUrl } = await startServer(fakeApp);
    try {
      const result = await request(
        '/api/iching/interpret',
        { method: 'POST', body: { question: '问题', throws: validThrows, model: '3b' } },
        fakeBaseUrl,
      );
      expect(result.status).toBe(200);
      expect(result.body.ok).toBe(true);
      expect((result.body.data as JsonRecord).model).toMatchObject({
        requested: '3b',
        actualModel: 'qwen2.5:3b',
      });
    } finally {
      await closeServer(fakeServer);
    }
  });

  it('maps model timeouts and unavailable models to non-200 responses', async () => {
    const base = createIChingService();
    const timeoutService: InterpretationService = {
      async interpret() {
        throw new InterpretationError('MODEL_TIMEOUT', 'model timed out', 504);
      },
    };
    const unavailableService: InterpretationService = {
      async interpret() {
        throw new InterpretationError('MODEL_UNAVAILABLE', 'model unavailable', 503);
      },
    };
    for (const [interpretation, status] of [
      [timeoutService, 504],
      [unavailableService, 503],
    ] as const) {
      const app = createApp({ iching: { ...base, interpretation } });
      const { server: instance, baseUrl: root } = await startServer(app);
      try {
        const result = await request(
          '/api/iching/interpret',
          { method: 'POST', body: { question: '问题', throws: validThrows, model: '7b' } },
          root,
        );
        expect(result.status).toBe(status);
        expect(errorCode(result)).toBe(status === 504 ? 'MODEL_TIMEOUT' : 'MODEL_UNAVAILABLE');
      } finally {
        await closeServer(instance);
      }
    }
  });

  it('exposes model metadata without network addresses', async () => {
    const result = await request('/api/iching/models');
    expect(result.status).toBe(200);
    const data = result.body.data as JsonRecord;
    expect(data.interpretationAvailable).toBe(false);
    const models = data.models as Array<JsonRecord>;
    expect(models.map((model) => model.key)).toEqual(['3b', '7b']);
    expect(models.every((model) => model.configured === false)).toBe(true);
    expect(JSON.stringify(result.body)).not.toContain('http://');
  });

  it('validates the follow-up route and reports missing models clearly', async () => {
    const valid = await request('/api/iching/follow-up', {
      method: 'POST',
      body: {
        question: '我该不该换工作？',
        followUp: '第一步做什么？',
        throws: validThrows,
        model: '7b',
        messages: [],
      },
    });
    expect(valid.status).toBe(503);
    expect(errorCode(valid)).toBe('MODEL_NOT_CONFIGURED');

    const badQuestion = await request('/api/iching/follow-up', {
      method: 'POST',
      body: {
        question: '我该不该换工作？',
        followUp: '   ',
        throws: validThrows,
        model: '7b',
        messages: [],
      },
    });
    expect(badQuestion.status).toBe(400);
    expect(errorCode(badQuestion)).toBe('INVALID_REQUEST_BODY');

    const badMessages = await request('/api/iching/follow-up', {
      method: 'POST',
      body: {
        question: '我该不该换工作？',
        followUp: '第一步做什么？',
        throws: validThrows,
        model: '7b',
        messages: 'not-an-array',
      },
    });
    expect(badMessages.status).toBe(400);
    expect(errorCode(badMessages)).toBe('INVALID_REQUEST_BODY');
  });

  it('keeps the follow-up route POST-only', async () => {
    const result = await request('/api/iching/follow-up');
    expect(result.status).toBe(405);
    expect(result.headers.get('allow')).toBe('POST');
  });

  it('keeps the route POST-only', async () => {
    const result = await request('/api/iching/interpret');
    expect(result.status).toBe(405);
    expect(result.headers.get('allow')).toBe('POST');
  });
});
