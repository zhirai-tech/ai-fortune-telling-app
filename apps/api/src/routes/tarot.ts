import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../../shared/src/errors.js';
import { TarotError } from '../../../../modules/tarot/errors.js';
import type { TarotService } from '../../../../modules/tarot/types.js';

function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

function handleTarotError(res: Response, error: unknown): boolean {
  if (error instanceof TarotError) {
    sendError(res, error.statusCode, error.code, error.message);
    return true;
  }
  return false;
}

function readQuestion(value: unknown): string {
  if (typeof value !== 'string') {
    throw new TarotError('TAROT_INVALID_QUESTION', 'question must be a string', 400);
  }
  const question = value.trim();
  if (!question) throw new TarotError('TAROT_INVALID_QUESTION', 'question must not be empty', 400);
  if (question.length > 1000) {
    throw new TarotError('TAROT_INVALID_QUESTION', 'question is too long', 400);
  }
  return question;
}

export function createTarotRouter(service: TarotService): Router {
  const router = Router();

  router.post('/draw', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new AppError('INVALID_REQUEST_BODY', 'Request body must be an object', 400);
      }
      const question = readQuestion(body.question);
      const spread = body.spread === undefined ? undefined : String(body.spread);
      const draw = service.draw(question, spread);
      res.status(200).json({ ok: true, data: draw });
    } catch (error) {
      if (!handleTarotError(res, error)) throw error;
    }
  });

  router.post('/interpret', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new AppError('INVALID_REQUEST_BODY', 'Request body must be an object', 400);
      }
      if (typeof body.drawId !== 'string' || !body.drawId.trim()) {
        throw new AppError('INVALID_REQUEST_BODY', 'drawId must be a non-empty string', 400);
      }
      const interpretation = await service.interpret(body.drawId.trim());
      res.status(200).json({ ok: true, data: interpretation });
    } catch (error) {
      if (!handleTarotError(res, error)) throw error;
    }
  });

  router.all('/draw', (_req, res) => {
    res.setHeader('Allow', 'POST');
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed; use POST');
  });
  router.all('/interpret', (_req, res) => {
    res.setHeader('Allow', 'POST');
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed; use POST');
  });

  return router;
}
