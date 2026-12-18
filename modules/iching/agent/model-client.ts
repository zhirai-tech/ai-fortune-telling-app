import { InterpretationError } from './errors.js';
import type {
  ChatClient,
  ChatMessage,
  ChatOptions,
  ChatResult,
  ModelClientConfig,
} from './types.js';

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

export function createOpenAICompatibleChatClient(config: ModelClientConfig): ChatClient {
  const baseUrl = normalizeBaseUrl(config.baseUrl);
  if (!baseUrl) {
    throw new InterpretationError('MODEL_NOT_CONFIGURED', 'Model base URL is not configured', 503);
  }
  const fetchImpl = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs;

  return {
    async chat(model: string, messages: readonly ChatMessage[], options: ChatOptions = {}) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      const started = Date.now();
      try {
        const response = await fetchImpl(`${baseUrl}/chat/completions`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            ...(config.apiKey ? { authorization: `Bearer ${config.apiKey}` } : {}),
          },
          body: JSON.stringify({
            model,
            messages,
            temperature: options.temperature ?? 0,
            max_tokens: options.maxTokens ?? 800,
            stream: false,
            ...(options.responseFormat ? { response_format: { type: 'json_object' } } : {}),
          }),
          signal: controller.signal,
        });

        const text = await response.text();
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) {
            throw new InterpretationError(
              'MODEL_AUTH_ERROR',
              `Model endpoint rejected credentials (HTTP ${response.status})`,
              502,
              { httpStatus: response.status },
            );
          }
          if (response.status === 404) {
            throw new InterpretationError(
              'MODEL_NOT_FOUND',
              `Model endpoint or model was not found (HTTP ${response.status})`,
              502,
              { httpStatus: response.status },
            );
          }
          if (response.status === 429) {
            throw new InterpretationError(
              'MODEL_RATE_LIMITED',
              `Model endpoint rate limited the request (HTTP ${response.status})`,
              503,
              { httpStatus: response.status },
            );
          }
          throw new InterpretationError(
            'MODEL_HTTP_ERROR',
            `Model endpoint returned HTTP ${response.status}`,
            502,
            { httpStatus: response.status },
          );
        }

        let body: unknown;
        try {
          body = JSON.parse(text);
        } catch {
          throw new InterpretationError(
            'MODEL_OUTPUT_INVALID',
            'Local model returned non-JSON HTTP body',
            502,
          );
        }

        const record = body as {
          model?: unknown;
          choices?: Array<{
            message?: { content?: unknown };
            finish_reason?: unknown;
          }>;
          usage?: {
            prompt_tokens?: unknown;
            completion_tokens?: unknown;
            total_tokens?: unknown;
          };
        };
        const actualModel = typeof record.model === 'string' ? record.model : '';
        const modelMatches =
          actualModel === model ||
          actualModel.startsWith(`${model}-`) ||
          actualModel.startsWith(`${model}:`);
        if (!modelMatches) {
          throw new InterpretationError(
            'MODEL_ID_MISMATCH',
            'Model response ID does not match the requested model',
            502,
            { requested: model, actual: actualModel || null },
          );
        }
        const choice = record.choices?.[0];
        const content = choice?.message?.content;
        if (typeof content !== 'string' || content.trim() === '') {
          throw new InterpretationError(
            'MODEL_OUTPUT_INVALID',
            'Local model returned an empty or malformed message',
            502,
          );
        }
        const usage = record.usage
          ? {
              promptTokens:
                typeof record.usage.prompt_tokens === 'number'
                  ? record.usage.prompt_tokens
                  : undefined,
              completionTokens:
                typeof record.usage.completion_tokens === 'number'
                  ? record.usage.completion_tokens
                  : undefined,
              totalTokens:
                typeof record.usage.total_tokens === 'number'
                  ? record.usage.total_tokens
                  : undefined,
            }
          : undefined;
        const result: ChatResult = {
          content,
          model: actualModel,
          elapsedMs: Date.now() - started,
          ...(usage ? { usage } : {}),
          ...(typeof choice?.finish_reason === 'string'
            ? { finishReason: choice.finish_reason }
            : {}),
        };
        if (options.label) {
          console.info(
            `[model] ${options.label} model=${result.model} status=ok elapsedMs=${result.elapsedMs}`,
          );
        }
        return result;
      } catch (error) {
        if (options.label) {
          const code =
            error instanceof InterpretationError
              ? error.code
              : controller.signal.aborted
                ? 'MODEL_TIMEOUT'
                : 'MODEL_UNAVAILABLE';
          console.warn(
            `[model] ${options.label} model=${model} status=error code=${code} elapsedMs=${Date.now() - started}`,
          );
        }
        if (error instanceof InterpretationError) throw error;
        if (controller.signal.aborted) {
          throw new InterpretationError(
            'MODEL_TIMEOUT',
            `Local model request exceeded ${timeoutMs} ms`,
            504,
          );
        }
        throw new InterpretationError('MODEL_UNAVAILABLE', 'Local model request failed', 503);
      } finally {
        clearTimeout(timer);
      }
    },
  };
}
