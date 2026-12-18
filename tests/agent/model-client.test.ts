import { describe, expect, it, vi } from 'vitest';
import { createOpenAICompatibleChatClient } from '../../modules/iching/agent/model-client.js';
import { InterpretationError } from '../../modules/iching/agent/errors.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('local OpenAI-compatible model client', () => {
  it('sends the configured model and parses usage', async () => {
    let capturedUrl = '';
    let capturedBody: Record<string, unknown> = {};
    const fetchImpl = (async (input: string | URL | Request, init?: RequestInit) => {
      capturedUrl = String(input);
      capturedBody = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return jsonResponse({
        model: 'qwen2.5:3b',
        choices: [{ message: { content: '{"ok":true}' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15 },
      });
    }) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'http://local-model.test/v1/',
      timeoutMs: 5000,
      fetchImpl,
    });
    const result = await client.chat('qwen2.5:3b', [{ role: 'user', content: '你好' }], {
      responseFormat: true,
    });
    expect(capturedUrl).toBe('http://local-model.test/v1/chat/completions');
    expect(capturedBody.model).toBe('qwen2.5:3b');
    expect(capturedBody.response_format).toEqual({ type: 'json_object' });
    expect(result.model).toBe('qwen2.5:3b');
    expect(result.usage).toEqual({ promptTokens: 10, completionTokens: 5, totalTokens: 15 });
  });

  it('logs only operation, model, status and duration', async () => {
    const fetchImpl = (async () =>
      jsonResponse({
        model: 'qwen2.5:3b',
        choices: [{ message: { content: '{"ok":true}' } }],
      })) as typeof fetch;
    const info = vi.spyOn(console, 'info').mockImplementation(() => {});
    try {
      const client = createOpenAICompatibleChatClient({
        baseUrl: 'http://local-model.test/v1',
        timeoutMs: 5000,
        fetchImpl,
      });
      await client.chat('qwen2.5:3b', [{ role: 'user', content: '私密问题' }], {
        label: 'iching.interpret',
      });
      const line = String(info.mock.calls[0]?.[0] ?? '');
      expect(line).toContain('iching.interpret');
      expect(line).toContain('qwen2.5:3b');
      expect(line).toContain('status=ok');
      expect(line).not.toContain('私密问题');
    } finally {
      info.mockRestore();
    }
  });

  it('sends an optional bearer API key for remote-compatible endpoints', async () => {
    let headers: Record<string, string> = {};
    const fetchImpl = (async (_input: string | URL | Request, init?: RequestInit) => {
      headers = Object.fromEntries(new Headers(init?.headers).entries());
      return jsonResponse({
        model: 'remote-model-2026-01-01',
        choices: [{ message: { content: 'ok' } }],
      });
    }) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'https://remote-model.test/v1',
      apiKey: 'test-key',
      timeoutMs: 5000,
      fetchImpl,
    });
    const result = await client.chat('remote-model', [{ role: 'user', content: 'x' }]);
    expect(headers.authorization).toBe('Bearer test-key');
    expect(result.model).toBe('remote-model-2026-01-01');
  });

  it('rejects a mismatched response model instead of silently accepting it', async () => {
    const fetchImpl = (async () =>
      jsonResponse({
        model: 'other-model',
        choices: [{ message: { content: '{}' } }],
      })) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'http://local-model.test/v1',
      timeoutMs: 5000,
      fetchImpl,
    });
    await expect(client.chat('qwen2.5:3b', [{ role: 'user', content: 'x' }])).rejects.toMatchObject(
      {
        code: 'MODEL_ID_MISMATCH',
      },
    );
  });

  it('maps an aborted request to MODEL_TIMEOUT', async () => {
    const fetchImpl = ((_input: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted')));
      })) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'http://local-model.test/v1',
      timeoutMs: 20,
      fetchImpl,
    });
    await expect(client.chat('qwen2.5:7b', [{ role: 'user', content: 'x' }])).rejects.toMatchObject(
      { code: 'MODEL_TIMEOUT' },
    );
  });

  it('classifies authentication, not-found and rate-limit responses', async () => {
    for (const [status, code] of [
      [401, 'MODEL_AUTH_ERROR'],
      [403, 'MODEL_AUTH_ERROR'],
      [404, 'MODEL_NOT_FOUND'],
      [429, 'MODEL_RATE_LIMITED'],
    ] as const) {
      const fetchImpl = (async () => new Response('{}', { status })) as typeof fetch;
      const client = createOpenAICompatibleChatClient({
        baseUrl: 'http://model.test/v1',
        timeoutMs: 5000,
        fetchImpl,
      });
      await expect(
        client.chat('qwen2.5:7b', [{ role: 'user', content: 'x' }]),
      ).rejects.toMatchObject({ code, details: { httpStatus: status } });
    }
  });

  it('accepts a provider snapshot suffix for the requested model', async () => {
    const fetchImpl = (async () =>
      jsonResponse({
        model: 'qwen2.5:7b-2026-01-01',
        choices: [{ message: { content: 'ok' } }],
      })) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'http://model.test/v1',
      timeoutMs: 5000,
      fetchImpl,
    });
    const result = await client.chat('qwen2.5:7b', [{ role: 'user', content: 'x' }]);
    expect(result.model).toBe('qwen2.5:7b-2026-01-01');
  });

  it('maps non-2xx responses to MODEL_HTTP_ERROR', async () => {
    const fetchImpl = (async () => new Response('nope', { status: 503 })) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'http://local-model.test/v1',
      timeoutMs: 5000,
      fetchImpl,
    });
    await expect(
      client.chat('qwen2.5:7b', [{ role: 'user', content: 'x' }]),
    ).rejects.toBeInstanceOf(InterpretationError);
  });

  it('rejects empty completion content', async () => {
    const fetchImpl = (async () =>
      jsonResponse({
        model: 'qwen2.5:7b',
        choices: [{ message: { content: '   ' } }],
      })) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'http://local-model.test/v1',
      timeoutMs: 5000,
      fetchImpl,
    });
    await expect(client.chat('qwen2.5:7b', [{ role: 'user', content: 'x' }])).rejects.toMatchObject(
      { code: 'MODEL_OUTPUT_INVALID' },
    );
  });

  it('rejects malformed completion content', async () => {
    const fetchImpl = (async () =>
      jsonResponse({ model: 'qwen2.5:7b', choices: [] })) as typeof fetch;
    const client = createOpenAICompatibleChatClient({
      baseUrl: 'http://local-model.test/v1',
      timeoutMs: 5000,
      fetchImpl,
    });
    await expect(client.chat('qwen2.5:7b', [{ role: 'user', content: 'x' }])).rejects.toMatchObject(
      {
        code: 'MODEL_OUTPUT_INVALID',
      },
    );
  });
});
