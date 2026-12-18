import { createOpenAICompatibleChatClient } from '../../../modules/iching/agent/model-client.js';
import type { ChatClient } from '../../../modules/iching/agent/types.js';
import { loadEnv, type AppEnv } from '../config/env.js';

export type ModelProfile = '3b' | '7b';

export interface ModelGateway {
  readonly available: boolean;
  readonly models: { readonly '3b': string | null; readonly '7b': string | null };
  readonly timeoutMs: number;
  readonly client: ChatClient | null;
  model(profile: ModelProfile): string | null;
  preferred(order: readonly ModelProfile[]): string | null;
}

/**
 * Shared model configuration and client factory.
 *
 * This only centralises environment reading and client construction. Each business
 * keeps its own model preference, prompt, timeout behaviour, structured validation
 * and fallback.
 */
export function createModelGateway(env: AppEnv = loadEnv()): ModelGateway {
  const models = {
    '3b': env.AI_MODEL_3B ?? null,
    '7b': env.AI_MODEL_7B ?? null,
  } as const;
  const client = env.AI_BASE_URL
    ? createOpenAICompatibleChatClient({
        baseUrl: env.AI_BASE_URL,
        ...(env.AI_API_KEY ? { apiKey: env.AI_API_KEY } : {}),
        timeoutMs: env.AI_TIMEOUT_MS,
      })
    : null;

  return {
    available: Boolean(client && (models['3b'] || models['7b'])),
    models,
    timeoutMs: env.AI_TIMEOUT_MS,
    client,
    model(profile) {
      return models[profile];
    },
    preferred(order) {
      for (const profile of order) {
        const model = models[profile];
        if (model) return model;
      }
      return null;
    },
  };
}

let sharedGateway: ModelGateway | undefined;

export function getModelGateway(): ModelGateway {
  sharedGateway ??= createModelGateway();
  return sharedGateway;
}
