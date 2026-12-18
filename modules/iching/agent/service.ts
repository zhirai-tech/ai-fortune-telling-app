import type { KnowledgeText } from '../knowledge/query-types.js';
import { buildGroundedContext, type GroundedContext } from './context.js';
import { InterpretationError } from './errors.js';
import { buildFollowUpMessages, buildInterpretMessages } from './prompt.js';
import type {
  ChatClient,
  FollowUpMessage,
  FollowUpRequest,
  FollowUpResult,
  InterpretationRequest,
  InterpretationResult,
  InterpretationService,
  InterpretationServiceConfig,
  ModelKey,
} from './types.js';
import {
  findInvalidHexagramMentions,
  findInvalidLineMentions,
  findUnsupportedQuotes,
  parseModelOutput,
} from './validation.js';

const DISCLAIMER =
  '本解读由本地 AI 模型生成，仅供文化学习与自我反思，不构成医疗、法律、投资或其他专业建议；经典原文以知识库为准。';

function validateQuestion(question: string): string {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new InterpretationError('INVALID_QUESTION', 'Question must not be empty', 400);
  }
  if (trimmed.length > 2000) {
    throw new InterpretationError('INVALID_QUESTION', 'Question is too long (max 2000)', 400);
  }
  return trimmed;
}

function validateFollowUpQuestion(question: string): string {
  const trimmed = question.trim();
  if (!trimmed) {
    throw new InterpretationError('INVALID_QUESTION', 'Follow-up question must not be empty', 400);
  }
  if (trimmed.length > 1000) {
    throw new InterpretationError(
      'INVALID_QUESTION',
      'Follow-up question is too long (max 1000)',
      400,
    );
  }
  return trimmed;
}

function validateMessages(messages: unknown): FollowUpMessage[] {
  if (!Array.isArray(messages)) {
    throw new InterpretationError('INVALID_MESSAGES', 'Messages must be an array', 400);
  }
  if (messages.length > 8) {
    throw new InterpretationError('INVALID_MESSAGES', 'At most 8 prior messages', 400);
  }
  return messages.map((item) => {
    if (!item || typeof item !== 'object') {
      throw new InterpretationError('INVALID_MESSAGES', 'Invalid message', 400);
    }
    const message = item as { role?: unknown; content?: unknown };
    if (message.role !== 'user' && message.role !== 'assistant') {
      throw new InterpretationError('INVALID_MESSAGES', 'Invalid message role', 400);
    }
    if (typeof message.content !== 'string' || !message.content.trim()) {
      throw new InterpretationError('INVALID_MESSAGES', 'Message content must be non-empty', 400);
    }
    if (message.content.length > 3000) {
      throw new InterpretationError('INVALID_MESSAGES', 'Message content is too long', 400);
    }
    return { role: message.role, content: message.content.trim() };
  });
}

function modelIdFor(model: ModelKey, config: InterpretationServiceConfig): string {
  if (model === '3b' && config.model3b) return config.model3b;
  if (model === '7b' && config.model7b) return config.model7b;
  if (model !== '3b' && model !== '7b') {
    throw new InterpretationError('INVALID_MODEL', 'Model must be 3b or 7b', 400);
  }
  throw new InterpretationError(
    'MODEL_NOT_CONFIGURED',
    `Local ${model.toUpperCase()} model is not configured`,
    503,
  );
}

function modelMeta(
  requested: ModelKey,
  modelId: string,
  chat: { model: string; usage?: unknown; elapsedMs: number },
): InterpretationResult['model'] {
  return {
    requested,
    modelId,
    actualModel: chat.model,
    ...(chat.usage ? { usage: chat.usage as InterpretationResult['model']['usage'] } : {}),
    elapsedMs: chat.elapsedMs,
  };
}

function validateModelText(
  values: readonly string[],
  context: GroundedContext,
  knowledge: InterpretationServiceConfig['knowledge'],
  extraAllowedTexts: readonly string[] = [],
): void {
  const unsupportedQuotes = findUnsupportedQuotes(values, [
    ...context.selected.map((text: KnowledgeText) => text.text ?? ''),
    context.primary.hexagramName,
    context.relating.hexagramName,
    ...extraAllowedTexts,
  ]);
  if (unsupportedQuotes.length > 0) {
    throw new InterpretationError(
      'MODEL_UNSUPPORTED_QUOTE',
      'Model output contains quotes that do not match the provided classical texts',
      502,
      unsupportedQuotes,
    );
  }

  const summaries = knowledge.listHexagramSummaries();
  const summaryById = new Map(summaries.map((summary) => [summary.id, summary]));
  const primaryShort = summaryById.get(context.primary.hexagramId)?.nameShort;
  const relatingShort = summaryById.get(context.relating.hexagramId)?.nameShort;
  const invalidHexagramMentions = findInvalidHexagramMentions(values, summaries, [
    context.primary.hexagramName,
    context.relating.hexagramName,
    ...(primaryShort ? [primaryShort] : []),
    ...(relatingShort ? [relatingShort] : []),
  ]);
  if (invalidHexagramMentions.length > 0) {
    throw new InterpretationError(
      'MODEL_HEXAGRAM_MISMATCH',
      'Model output mentions a hexagram that is not the primary or relating hexagram',
      502,
      invalidHexagramMentions,
    );
  }

  const invalidLineMentions = findInvalidLineMentions(values, context.cast.changingLines);
  if (invalidLineMentions.length > 0) {
    throw new InterpretationError(
      'MODEL_LINE_MISMATCH',
      'Model output mentions a line position that is not changing',
      502,
      invalidLineMentions,
    );
  }
}

export function createInterpretationService(
  config: InterpretationServiceConfig,
): InterpretationService {
  if (!config.model3b && !config.model7b) {
    throw new InterpretationError(
      'MODEL_NOT_CONFIGURED',
      'At least one local model ID must be configured',
      503,
    );
  }
  const client: ChatClient = config.client;

  const interpret = async (request: InterpretationRequest): Promise<InterpretationResult> => {
    const question = validateQuestion(request.question);
    const modelId = modelIdFor(request.model, config);
    const context = buildGroundedContext(config.engine, config.knowledge, request.throws, question);

    const chat = await client.chat(modelId, buildInterpretMessages(context.promptContext), {
      maxTokens: 900,
      temperature: 0,
      responseFormat: true,
      label: 'iching.interpret',
    });
    const parsed = parseModelOutput(chat.content);
    const modelTextValues = [
      parsed.plainExplanation,
      parsed.questionAnalysis,
      parsed.advice,
      ...parsed.limitations,
    ];
    validateModelText(modelTextValues, context, config.knowledge, [question]);

    const serverLimitations: string[] = [];
    if (context.statuses.some((status) => status !== 'VERIFIED')) {
      serverLimitations.push(
        `本次引用的部分文本核验状态为 ${context.statuses.join('/')}，不是完全学术核验；解释不得把未核验内容说成定论。`,
      );
    }
    if (context.primary.commentary.wenyan.available === false) {
      serverLimitations.push('本卦缺少独立文言文本；本次解读没有补写该缺失内容。');
    }
    serverLimitations.push('白话解释、问题分析和行动建议均为 AI 生成，不是经典原文。');

    return Object.freeze({
      question,
      hexagram: context.hexagram,
      classicalTexts: context.citations,
      interpretation: Object.freeze({
        plainExplanation: parsed.plainExplanation,
        questionAnalysis: parsed.questionAnalysis,
        advice: parsed.advice,
        limitations: Object.freeze([...serverLimitations, ...parsed.limitations]),
      }),
      sourceSummary: Object.freeze({
        datasetVersion: context.primary.datasetVersion,
        selectedTextCount: context.citations.length,
        verificationStatuses: Object.freeze([...context.statuses]),
      }),
      model: Object.freeze(modelMeta(request.model, modelId, chat)),
      validation: Object.freeze({
        jsonValid: true,
        quoteCheck: 'pass',
        unsupportedQuotes: Object.freeze([]),
        ignoredFields: Object.freeze(parsed.ignoredFields),
        invalidHexagramMentions: Object.freeze([]),
        invalidLineMentions: Object.freeze([]),
      }),
      disclaimer: DISCLAIMER,
    });
  };

  const followUp = async (request: FollowUpRequest): Promise<FollowUpResult> => {
    const question = validateQuestion(request.question);
    const followUpQuestion = validateFollowUpQuestion(request.followUp);
    const messages = validateMessages(request.messages);
    const modelId = modelIdFor(request.model, config);
    const context = buildGroundedContext(config.engine, config.knowledge, request.throws, question);

    const chat = await client.chat(
      modelId,
      buildFollowUpMessages(context.promptContext, messages, followUpQuestion),
      { maxTokens: 700, temperature: 0.2, label: 'iching.followup' },
    );
    const answer = chat.content.trim();
    if (!answer) {
      throw new InterpretationError('MODEL_OUTPUT_INVALID', 'Model returned an empty answer', 502);
    }
    if (answer.length > 6000) {
      throw new InterpretationError('MODEL_OUTPUT_INVALID', 'Model answer is too long', 502);
    }
    validateModelText([answer], context, config.knowledge, [question, followUpQuestion]);

    return Object.freeze({
      question,
      followUp: followUpQuestion,
      hexagram: context.hexagram,
      answer,
      classicalTexts: context.citations,
      model: Object.freeze(modelMeta(request.model, modelId, chat)),
      disclaimer: DISCLAIMER,
    });
  };

  return Object.freeze({ interpret, followUp });
}
