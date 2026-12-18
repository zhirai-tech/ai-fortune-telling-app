import { Router, type Request, type Response } from 'express';
import { AppError } from '../../../../shared/src/errors.js';
import { isDateKey, localDateKey } from '../../../../modules/daily/service.js';
import type { DailyFortuneService } from '../../../../modules/daily/types.js';

const MAX_PAST_DAYS = 31;
const MAX_FUTURE_DAYS = 1;

function dayNumber(year: number, month: number, day: number): number {
  return Math.round(Date.UTC(year, month - 1, day) / 86_400_000);
}

function parseRequestedDate(value: unknown, today: string): string {
  if (value === undefined) return today;
  if (typeof value !== 'string' || !isDateKey(value)) {
    throw new AppError('INVALID_DATE', 'Query parameter date must be YYYY-MM-DD', 400);
  }
  const todayNumber = dayNumber(
    Number(today.slice(0, 4)),
    Number(today.slice(5, 7)),
    Number(today.slice(8, 10)),
  );
  const requestedNumber = dayNumber(
    Number(value.slice(0, 4)),
    Number(value.slice(5, 7)),
    Number(value.slice(8, 10)),
  );
  const difference = requestedNumber - todayNumber;
  if (difference < -MAX_PAST_DAYS || difference > MAX_FUTURE_DAYS) {
    throw new AppError(
      'DATE_OUT_OF_RANGE',
      `date must be within ${MAX_PAST_DAYS} days in the past and ${MAX_FUTURE_DAYS} day ahead`,
      400,
    );
  }
  return value;
}

export function createDailyRouter(service: DailyFortuneService): Router {
  const router = Router();

  router.get('/today', async (req: Request, res: Response) => {
    try {
      const today = localDateKey(new Date());
      const date = parseRequestedDate(req.query.date, today);
      const fortune = await service.getToday(date);
      res.setHeader('cache-control', 'no-store');
      res.status(200).json({
        ok: true,
        data: { ...fortune, available: service.available },
      });
    } catch (error) {
      if (error instanceof AppError) {
        res.status(error.statusCode).json(error.toPayload());
        return;
      }
      throw error;
    }
  });

  router.all('/today', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET');
    res.status(405).json({
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed; use GET' },
    });
  });

  return router;
}
