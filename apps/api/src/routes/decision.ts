import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../../shared/src/errors.js';
import { DECISION_METHODS } from '../../../../modules/decision/types.js';
import type {
  DecisionMethod,
  DecisionRequest,
  DecisionService,
} from '../../../../modules/decision/types.js';
import { DecisionInputError } from '../../../../modules/decision/service.js';
import { DecisionSessionError } from '../../../../modules/decision/session.js';

const METHODS = new Set<string>(['auto', ...DECISION_METHODS]);

function readBody(body: unknown): DecisionRequest {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('INVALID_REQUEST_BODY', 'Request body must be a JSON object', 400);
  }
  const record = body as Record<string, unknown>;
  if (typeof record.problem !== 'string' || !record.problem.trim()) {
    throw new AppError('INVALID_REQUEST_BODY', 'problem must be a non-empty string', 400);
  }
  if (record.context !== undefined && typeof record.context !== 'string') {
    throw new AppError('INVALID_REQUEST_BODY', 'context must be a string', 400);
  }
  let options: string[] | undefined;
  if (record.options !== undefined) {
    if (!Array.isArray(record.options) || record.options.some((item) => typeof item !== 'string')) {
      throw new AppError('INVALID_REQUEST_BODY', 'options must be an array of strings', 400);
    }
    options = record.options
      .map((item: string) => item.trim())
      .filter(Boolean)
      .slice(0, 6);
  }
  let method: DecisionMethod | 'auto' | undefined;
  if (record.method !== undefined) {
    if (typeof record.method !== 'string' || !METHODS.has(record.method)) {
      throw new AppError('INVALID_REQUEST_BODY', 'method is not supported', 400);
    }
    method = record.method as DecisionMethod | 'auto';
  }
  if (record.useIChing !== undefined && typeof record.useIChing !== 'boolean') {
    throw new AppError('INVALID_REQUEST_BODY', 'useIChing must be a boolean', 400);
  }
  if (record.skipClarification !== undefined && typeof record.skipClarification !== 'boolean') {
    throw new AppError('INVALID_REQUEST_BODY', 'skipClarification must be a boolean', 400);
  }
  if (record.sessionId !== undefined && typeof record.sessionId !== 'string') {
    throw new AppError('INVALID_REQUEST_BODY', 'sessionId must be a string', 400);
  }
  if (record.revision !== undefined && !Number.isInteger(record.revision)) {
    throw new AppError('INVALID_REQUEST_BODY', 'revision must be an integer', 400);
  }
  let clarifications: DecisionRequest['clarifications'];
  if (record.clarifications !== undefined) {
    if (!Array.isArray(record.clarifications)) {
      throw new AppError('INVALID_REQUEST_BODY', 'clarifications must be an array', 400);
    }
    clarifications = record.clarifications.map((item) => {
      const row = item as { question?: unknown; answer?: unknown };
      if (
        typeof row.question !== 'string' ||
        typeof row.answer !== 'string' ||
        !row.question.trim() ||
        !row.answer.trim()
      ) {
        throw new AppError('INVALID_REQUEST_BODY', 'Invalid clarification entry', 400);
      }
      return { question: row.question.trim(), answer: row.answer.trim().slice(0, 1000) };
    });
  }
  return {
    problem: record.problem.trim(),
    ...(typeof record.context === 'string' ? { context: record.context.trim() } : {}),
    ...(options && options.length ? { options } : {}),
    ...(method ? { method } : {}),
    ...(typeof record.useIChing === 'boolean' ? { useIChing: record.useIChing } : {}),
    ...(clarifications ? { clarifications } : {}),
    ...(typeof record.skipClarification === 'boolean'
      ? { skipClarification: record.skipClarification }
      : {}),
    ...(typeof record.sessionId === 'string' && record.sessionId.trim()
      ? { sessionId: record.sessionId.trim() }
      : {}),
    ...(Number.isInteger(record.revision) ? { revision: Number(record.revision) } : {}),
  };
}

export function createDecisionRouter(service: DecisionService): Router {
  const router = Router();

  router.post('/analyze', async (req: Request, res: Response) => {
    try {
      const result = await service.analyze(readBody(req.body));
      res.status(200).json({ ok: true, data: result });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json(error.toPayload());
        return;
      }
      if (error instanceof DecisionInputError) {
        res.status(error.statusCode).json({
          error: { code: error.code, message: error.message },
        });
        return;
      }
      if (error instanceof DecisionSessionError) {
        res.status(error.statusCode).json({
          error: { code: error.code, message: error.message, details: error.details },
        });
        return;
      }
      console.error('[api] decision error:', error instanceof Error ? error.name : 'unknown');
      res.status(502).json({
        error: {
          code: 'DECISION_UNAVAILABLE',
          message: 'Decision analysis is temporarily unavailable',
        },
      });
    }
  });

  router.all('/analyze', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST');
    res.status(405).json({
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed; use POST' },
    });
  });

  return router;
}
