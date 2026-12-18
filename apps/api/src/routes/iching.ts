import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../../shared/src/errors.js';
import { CastInputError, HexagramDataError } from '../../../../modules/iching/engine/errors.js';
import { generateRandomCastInput } from '../../../../modules/iching/engine/random.js';
import type { CastResult } from '../../../../modules/iching/engine/types.js';
import { InterpretationError } from '../../../../modules/iching/agent/errors.js';
import type { FollowUpMessage, ModelKey } from '../../../../modules/iching/agent/types.js';
import { KnowledgeQueryError } from '../../../../modules/iching/knowledge/query-errors.js';
import type { KnowledgeLanguage } from '../../../../modules/iching/knowledge/query-types.js';
import type { IChingService } from '../iching-service.js';

interface ApiErrorBody {
  error: { code: string; message: string; details?: unknown };
}

function sendError(
  res: Response,
  status: number,
  code: string,
  message: string,
  details?: unknown,
): void {
  const body: ApiErrorBody = { error: { code, message } };
  if (details !== undefined) body.error.details = details;
  res.status(status).json(body);
}

function toResponseData(result: CastResult) {
  return {
    input: { throws: result.lines.map((line) => line.faces) },
    normalizedInput: result.normalizedInput,
    lines: result.lines.map((line) => ({
      position: line.position,
      faces: line.faces,
      value: line.value,
      yinYang: line.yinYang,
      changing: line.changing,
    })),
    values: result.values,
    primary: { id: result.primaryHexagramId, binary: result.primaryBinary },
    changingLines: result.changingLines,
    relating: { id: result.relatingHexagramId, binary: result.relatingBinary },
  };
}

function readThrows(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('INVALID_REQUEST_BODY', 'Request body must be a JSON object', 400);
  }
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== 'throws') {
    throw new AppError(
      'INVALID_REQUEST_BODY',
      'Request body must contain exactly one field: throws',
      400,
    );
  }
  const throws = (body as { throws?: unknown }).throws;
  if (!Array.isArray(throws)) {
    throw new AppError('INVALID_REQUEST_BODY', 'throws must be an array of six throws', 400);
  }
  return throws;
}

function castOrThrow(body: unknown, service: IChingService): CastResult {
  const throws = readThrows(body);
  return service.engine.cast(throws);
}

function methodNotAllowed(allowed: string): (req: Request, res: Response) => void {
  return (_req, res) => {
    res.setHeader('Allow', allowed);
    sendError(res, 405, 'METHOD_NOT_ALLOWED', `Method not allowed; use ${allowed}`);
  };
}

function parseHexagramId(raw: string): number {
  if (!/^\d+$/.test(raw)) {
    throw new KnowledgeQueryError(
      'INVALID_HEXAGRAM_ID',
      `Hexagram ID must be an integer, got ${raw}`,
      400,
    );
  }
  return Number(raw);
}

function parseLinePosition(raw: string): number {
  if (!/^[1-6]$/.test(raw)) {
    throw new KnowledgeQueryError(
      'INVALID_LINE_POSITION',
      `Line position must be an integer 1..6, got ${raw}`,
      400,
    );
  }
  return Number(raw);
}

function parseLanguage(value: unknown): KnowledgeLanguage {
  if (value === undefined) return 'zh';
  if (value === 'zh' || value === 'en') return value;
  throw new KnowledgeQueryError('INVALID_LANGUAGE', 'Language must be zh or en', 400);
}

function handleKnowledgeError(res: Response, error: unknown): boolean {
  if (error instanceof KnowledgeQueryError) {
    sendError(res, error.statusCode, error.code, error.message, error.details);
    return true;
  }
  return false;
}

interface InterpretBody {
  question: string;
  throws: unknown;
  model: ModelKey;
}

interface FollowUpBody extends InterpretBody {
  followUp: string;
  messages: readonly FollowUpMessage[];
}

function readInterpretBody(body: unknown): InterpretBody {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('INVALID_REQUEST_BODY', 'Request body must be a JSON object', 400);
  }
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.length !== 3 || keys.join(',') !== 'model,question,throws') {
    throw new AppError(
      'INVALID_REQUEST_BODY',
      'Request body must contain exactly: question, throws, model',
      400,
    );
  }
  if (typeof record.question !== 'string') {
    throw new AppError('INVALID_REQUEST_BODY', 'question must be a string', 400);
  }
  const question = record.question.trim();
  if (!question || question.length > 2000) {
    throw new AppError('INVALID_REQUEST_BODY', 'question must be 1..2000 characters', 400);
  }
  if (record.model !== '3b' && record.model !== '7b') {
    throw new AppError('INVALID_REQUEST_BODY', 'model must be 3b or 7b', 400);
  }
  if (!Array.isArray(record.throws)) {
    throw new AppError('INVALID_REQUEST_BODY', 'throws must be an array', 400);
  }
  return { question, throws: record.throws, model: record.model };
}

function readFollowUpBody(body: unknown): FollowUpBody {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new AppError('INVALID_REQUEST_BODY', 'Request body must be a JSON object', 400);
  }
  const record = body as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.length !== 5 || keys.join(',') !== 'followUp,messages,model,question,throws') {
    throw new AppError(
      'INVALID_REQUEST_BODY',
      'Request body must contain exactly: question, followUp, throws, model, messages',
      400,
    );
  }
  if (typeof record.question !== 'string' || !record.question.trim()) {
    throw new AppError('INVALID_REQUEST_BODY', 'question must be a non-empty string', 400);
  }
  if (record.question.length > 2000) {
    throw new AppError('INVALID_REQUEST_BODY', 'question is too long', 400);
  }
  if (typeof record.followUp !== 'string' || !record.followUp.trim()) {
    throw new AppError('INVALID_REQUEST_BODY', 'followUp must be a non-empty string', 400);
  }
  if (record.followUp.length > 1000) {
    throw new AppError('INVALID_REQUEST_BODY', 'followUp is too long', 400);
  }
  if (record.model !== '3b' && record.model !== '7b') {
    throw new AppError('INVALID_REQUEST_BODY', 'model must be 3b or 7b', 400);
  }
  if (!Array.isArray(record.throws)) {
    throw new AppError('INVALID_REQUEST_BODY', 'throws must be an array', 400);
  }
  if (!Array.isArray(record.messages)) {
    throw new AppError('INVALID_REQUEST_BODY', 'messages must be an array', 400);
  }
  return {
    question: record.question.trim(),
    followUp: record.followUp.trim(),
    throws: record.throws,
    model: record.model,
    messages: record.messages as FollowUpMessage[],
  };
}

function handleInterpretationError(res: Response, error: unknown): boolean {
  if (error instanceof CastInputError) {
    sendError(res, 400, error.code, error.message);
    return true;
  }
  if (error instanceof InterpretationError) {
    sendError(res, error.statusCode, error.code, error.message, error.details);
    return true;
  }
  if (error instanceof HexagramDataError) {
    console.error('[api] hexagram data error:', error.code);
    sendError(res, 500, 'CAST_DATA_ERROR', 'The hexagram data or calculation is unavailable');
    return true;
  }
  if (error instanceof KnowledgeQueryError) {
    sendError(res, error.statusCode, error.code, error.message, error.details);
    return true;
  }
  return false;
}

export function createIChingRouter(service: IChingService): Router {
  const router = Router();

  router.post('/cast', (req: Request, res: Response) => {
    try {
      const result = castOrThrow(req.body, service);
      res.status(200).json({ ok: true, data: toResponseData(result) });
    } catch (error) {
      if (error instanceof CastInputError) {
        sendError(res, 400, error.code, error.message);
        return;
      }
      if (error instanceof HexagramDataError) {
        console.error('[api] hexagram data error:', error.code);
        sendError(res, 500, 'CAST_DATA_ERROR', 'The hexagram data or calculation is unavailable');
        return;
      }
      throw error;
    }
  });

  router.post('/cast/random', (_req: Request, res: Response) => {
    try {
      const input = generateRandomCastInput();
      const result = service.engine.cast(input);
      res.status(200).json({ ok: true, data: toResponseData(result) });
    } catch (error) {
      if (error instanceof HexagramDataError) {
        console.error('[api] hexagram data error:', error.code);
        sendError(res, 500, 'CAST_DATA_ERROR', 'The hexagram data or calculation is unavailable');
        return;
      }
      throw error;
    }
  });

  router.post('/interpret', async (req: Request, res: Response) => {
    try {
      const body = readInterpretBody(req.body);
      if (!service.interpretation) {
        // Validate the cast before reporting the missing-model condition so
        // malformed casts still receive a deterministic client error.
        service.engine.cast(body.throws);
        throw new InterpretationError(
          'MODEL_NOT_CONFIGURED',
          'Local interpretation model is not configured',
          503,
        );
      }
      const data = await service.interpretation.interpret(body);
      res.status(200).json({ ok: true, data });
    } catch (error) {
      if (!handleInterpretationError(res, error)) throw error;
    }
  });

  router.post('/follow-up', async (req: Request, res: Response) => {
    try {
      const body = readFollowUpBody(req.body);
      if (!service.interpretation?.followUp) {
        service.engine.cast(body.throws);
        throw new InterpretationError(
          'MODEL_NOT_CONFIGURED',
          'Local interpretation model is not configured',
          503,
        );
      }
      const data = await service.interpretation.followUp(body);
      res.status(200).json({ ok: true, data });
    } catch (error) {
      if (!handleInterpretationError(res, error)) throw error;
    }
  });

  router.get('/models', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      data: {
        interpretationAvailable: service.interpretation !== null,
        models: [
          { key: '3b', modelId: service.models['3b'], configured: service.models['3b'] !== null },
          { key: '7b', modelId: service.models['7b'], configured: service.models['7b'] !== null },
        ],
      },
    });
  });

  router.get('/hexagrams', (req: Request, res: Response) => {
    try {
      const name = req.query.name;
      if (typeof name !== 'string' || !name.trim()) {
        throw new KnowledgeQueryError(
          'INVALID_QUERY',
          'Query parameter name is required and must be a non-empty string',
          400,
        );
      }
      res.status(200).json({ ok: true, data: service.knowledge.getHexagramByName(name) });
    } catch (error) {
      if (!handleKnowledgeError(res, error)) throw error;
    }
  });

  router.get('/hexagrams/:id/texts', (req: Request, res: Response) => {
    try {
      const id = parseHexagramId(String(req.params.id));
      res.status(200).json({ ok: true, data: service.knowledge.getHexagramTexts(id) });
    } catch (error) {
      if (!handleKnowledgeError(res, error)) throw error;
    }
  });

  router.get('/hexagrams/:id/lines/:position', (req: Request, res: Response) => {
    try {
      const id = parseHexagramId(String(req.params.id));
      const position = parseLinePosition(String(req.params.position));
      const language = parseLanguage(req.query.lang);
      res.status(200).json({
        ok: true,
        data: service.knowledge.getLine(id, position, language),
      });
    } catch (error) {
      if (!handleKnowledgeError(res, error)) throw error;
    }
  });

  router.get('/hexagrams/:id', (req: Request, res: Response) => {
    try {
      const id = parseHexagramId(String(req.params.id));
      res.status(200).json({ ok: true, data: service.knowledge.getHexagramById(id) });
    } catch (error) {
      if (!handleKnowledgeError(res, error)) throw error;
    }
  });

  router.all('/cast', methodNotAllowed('POST'));
  router.all('/cast/random', methodNotAllowed('POST'));
  router.all('/interpret', methodNotAllowed('POST'));
  router.all('/follow-up', methodNotAllowed('POST'));
  router.all('/models', methodNotAllowed('GET'));
  router.all('/hexagrams', methodNotAllowed('GET'));
  router.all('/hexagrams/:id/texts', methodNotAllowed('GET'));
  router.all('/hexagrams/:id/lines/:position', methodNotAllowed('GET'));
  router.all('/hexagrams/:id', methodNotAllowed('GET'));
  return router;
}
