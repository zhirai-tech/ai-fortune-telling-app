import { describe, expect, it } from 'vitest';
import { createModelGateway } from '../../infrastructure/src/ai/model-gateway.js';
import { loadEnv } from '../../infrastructure/src/config/env.js';

describe('shared model gateway', () => {
  it('centralises 3B/7B selection and timeout', () => {
    const gateway = createModelGateway(
      loadEnv({
        AI_BASE_URL: 'http://127.0.0.1:9/v1',
        AI_MODEL_3B: 'qwen2.5:3b',
        AI_MODEL_7B: 'qwen2.5:7b',
        AI_TIMEOUT_MS: '5000',
      } as NodeJS.ProcessEnv),
    );
    expect(gateway.available).toBe(true);
    expect(gateway.models).toEqual({ '3b': 'qwen2.5:3b', '7b': 'qwen2.5:7b' });
    expect(gateway.model('3b')).toBe('qwen2.5:3b');
    expect(gateway.preferred(['7b', '3b'])).toBe('qwen2.5:7b');
    expect(gateway.preferred(['3b', '7b'])).toBe('qwen2.5:3b');
    expect(gateway.timeoutMs).toBe(5000);
    expect(gateway.client).not.toBeNull();
  });

  it('stays unavailable without a base URL', () => {
    const gateway = createModelGateway(
      loadEnv({
        AI_MODEL_3B: 'qwen2.5:3b',
        AI_MODEL_7B: 'qwen2.5:7b',
      } as NodeJS.ProcessEnv),
    );
    expect(gateway.available).toBe(false);
    expect(gateway.client).toBeNull();
    expect(gateway.preferred(['7b', '3b'])).toBe('qwen2.5:7b');
  });

  it('returns null when no model is configured', () => {
    const gateway = createModelGateway(
      loadEnv({ AI_BASE_URL: 'http://127.0.0.1:9/v1' } as NodeJS.ProcessEnv),
    );
    expect(gateway.available).toBe(false);
    expect(gateway.preferred(['7b', '3b'])).toBeNull();
  });
});
