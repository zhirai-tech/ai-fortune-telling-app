import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../../shared/src/errors.js';
import { BaziError } from '../../../../modules/bazi/errors.js';
import type { BaziChart, BaziService } from '../../../../modules/bazi/types.js';
import { checkBaziConsistency } from '../../../../modules/bazi/consistency-check.js';
import { inspectBaziHistorySchema } from '../../../../modules/bazi/history-schema.js';

function sendError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

function handleBaziError(res: Response, error: unknown): boolean {
  if (error instanceof BaziError) {
    sendError(res, error.statusCode, error.code, error.message);
    return true;
  }
  return false;
}

export function createBaziRouter(service: BaziService): Router {
  const router = Router();

  router.post('/chart', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new AppError('INVALID_REQUEST_BODY', 'Request body must be an object', 400);
      }
      if (body.calendar === 'lunar') {
        throw new BaziError(
          'BAZI_LUNAR_NOT_SUPPORTED',
          'Lunar input is not supported in this version; use a Gregorian date',
          400,
        );
      }
      if (typeof body.date !== 'string' || !body.date.trim()) {
        throw new BaziError('BAZI_INVALID_DATE', 'date is required', 400);
      }
      const timeKnown = body.timeKnown === true;
      const gender = body.gender === undefined ? 'unspecified' : body.gender;
      if (gender !== 'male' && gender !== 'female' && gender !== 'unspecified') {
        throw new AppError(
          'INVALID_REQUEST_BODY',
          'gender must be male, female or unspecified',
          400,
        );
      }
      const chart = service.chart({
        date: body.date.trim(),
        time: typeof body.time === 'string' && body.time.trim() ? body.time.trim() : null,
        timeKnown,
        timezone: typeof body.timezone === 'string' ? body.timezone : undefined,
        gender,
        birthplace: typeof body.birthplace === 'string' ? body.birthplace : null,
        country: typeof body.country === 'string' ? body.country : null,
      });
      res.status(200).json({ ok: true, data: chart });
    } catch (error) {
      if (!handleBaziError(res, error)) throw error;
    }
  });

  router.post('/interpret', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new AppError('INVALID_REQUEST_BODY', 'Request body must be an object', 400);
      }
      if (typeof body.chartId !== 'string' || !body.chartId.trim()) {
        throw new AppError('INVALID_REQUEST_BODY', 'chartId must be a non-empty string', 400);
      }
      const question =
        typeof body.question === 'string' && body.question.trim()
          ? body.question.trim().slice(0, 1000)
          : undefined;
      const interpretation = await service.interpret(body.chartId.trim(), question);
      res.status(200).json({ ok: true, data: interpretation });
    } catch (error) {
      if (!handleBaziError(res, error)) throw error;
    }
  });

  router.all('/chart', (_req, res) => {
    res.setHeader('Allow', 'POST');
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed; use POST');
  });
  router.all('/interpret', (_req, res) => {
    res.setHeader('Allow', 'POST');
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed; use POST');
  });

  return router;
}

export function createBaziConsistencyRouter(): Router {
  const router = Router();

  router.post('/', (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new AppError('INVALID_REQUEST_BODY', 'Request body must be an object', 400);
      }
      const record = body.record;
      const schema = inspectBaziHistorySchema(record);
      if (!schema.safeToRead) {
        res.status(422).json({
          error: {
            code: 'BAZI_HISTORY_SCHEMA_INVALID',
            message: schema.summary,
            details: {
              classification: schema.classification,
              declaredVersion: schema.declaredVersion,
              issues: schema.issues.map((item) => item.id),
            },
          },
        });
        return;
      }
      const consistency = checkBaziConsistency(record as BaziChart);
      res.status(200).json({ ok: true, data: { schema, consistency } });
    } catch (error) {
      if (handleBaziError(res, error)) return;
      res.status(500).json({
        error: {
          code: 'BAZI_CONSISTENCY_FAILED',
          message: '一致性检查失败；历史记录未被修改。',
        },
      });
    }
  });

  router.all('/', (_req, res) => {
    res.setHeader('Allow', 'POST');
    sendError(res, 405, 'METHOD_NOT_ALLOWED', 'Method not allowed; use POST');
  });

  return router;
}
