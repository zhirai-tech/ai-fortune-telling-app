import { describe, expect, it } from 'vitest';
import { EnvValidationError, loadEnv } from '../../infrastructure/src/config/env.js';

describe('environment configuration', () => {
  it('applies safe development defaults', () => {
    const env = loadEnv({} as NodeJS.ProcessEnv);
    expect(env.NODE_ENV).toBe('development');
    expect(env.PORT).toBe(3100);
    expect(env.APP_NAME).toBe('yijing-agent');
    expect(env.DATABASE_URL).toBeUndefined();
  });

  it('parses explicit values', () => {
    const env = loadEnv({
      NODE_ENV: 'test',
      PORT: '3200',
      APP_NAME: 'agent-test',
      DATABASE_URL: 'mysql://app:secret@127.0.0.1:3306/yijing_agent_test',
      AI_PROVIDER: 'deepseek',
      AI_API_KEY: 'test-key',
    } as NodeJS.ProcessEnv);

    expect(env.NODE_ENV).toBe('test');
    expect(env.PORT).toBe(3200);
    expect(env.APP_NAME).toBe('agent-test');
    expect(env.DATABASE_URL).toBe('mysql://app:secret@127.0.0.1:3306/yijing_agent_test');
    expect(env.AI_PROVIDER).toBe('deepseek');
  });

  it('rejects an invalid port', () => {
    expect(() => loadEnv({ PORT: 'not-a-port' } as NodeJS.ProcessEnv)).toThrow(EnvValidationError);
  });

  it('rejects a non-mysql database URL', () => {
    expect(() => loadEnv({ DATABASE_URL: 'postgres://x' } as NodeJS.ProcessEnv)).toThrow(
      EnvValidationError,
    );
  });

  it('treats empty optional values as absent', () => {
    const env = loadEnv({
      AI_API_KEY: '',
      DATABASE_URL: '',
    } as NodeJS.ProcessEnv);
    expect(env.AI_API_KEY).toBeUndefined();
    expect(env.DATABASE_URL).toBeUndefined();
  });
});
