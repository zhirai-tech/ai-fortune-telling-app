import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import { AppError, isAppError } from '../../../shared/src/errors.js';
import { createIChingService, type IChingService } from './iching-service.js';
import { createIChingRouter } from './routes/iching.js';
import { createChatService, type ChatService } from './chat-service.js';
import { createDailyService } from './daily-service.js';
import { createDailyRouter } from './routes/daily.js';
import type { DailyFortuneService } from '../../../modules/daily/types.js';
import { AgentUnavailableError } from '../../../modules/agents/types.js';
import { createDecisionApiService } from './decision-service.js';
import { createDecisionRouter } from './routes/decision.js';
import { createAlgorithmsRouter } from './routes/algorithms.js';
import { createTarotRouter } from './routes/tarot.js';
import { createBaziConsistencyRouter, createBaziRouter } from './routes/bazi.js';
import { createTarotApiService } from './tarot-service.js';
import { createBaziApiService } from './bazi-service.js';
import type { TarotService } from '../../../modules/tarot/types.js';
import type { BaziService } from '../../../modules/bazi/types.js';
import type { DecisionService } from '../../../modules/decision/types.js';

export const SERVICE_VERSION = '0.1.0';

export interface AppDependencies {
  iching: IChingService;
  chat: ChatService | null;
  daily: DailyFortuneService;
  decision: DecisionService;
  tarot: TarotService;
  bazi: BaziService;
}

type BodyParserError = {
  type?: string;
  status?: number;
};

function isBodyParserError(value: unknown): value is BodyParserError {
  return typeof value === 'object' && value !== null && 'type' in value;
}

export function createApp(dependencies: Partial<AppDependencies> = {}) {
  const iching = dependencies.iching ?? createIChingService();
  const tarot = dependencies.tarot ?? createTarotApiService();
  const bazi = dependencies.bazi ?? createBaziApiService();
  const chat = dependencies.chat === undefined ? createChatService(tarot, bazi) : dependencies.chat;
  const daily = dependencies.daily ?? createDailyService();
  const decision = dependencies.decision ?? createDecisionApiService(iching);
  const app = express();
  app.disable('x-powered-by');
  app.use('/api/bazi/consistency', express.json({ limit: '512kb' }), createBaziConsistencyRouter());
  app.use(express.json({ limit: '16kb' }));

  // Kept for the Stage 1 health check. The versioned endpoint is /api/health.
  app.get('/health', (_req: Request, res: Response) => {
    res.status(200).json({
      status: 'ok',
      service: 'yijing-agent',
      stage: 'baseline',
    });
  });

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({
      ok: true,
      status: 'ok',
      service: 'yijing-agent',
      version: SERVICE_VERSION,
      stage: 'stage-2c',
      datasetVersion: iching.datasetVersion,
      interpretationAvailable: iching.interpretation !== null,
      interpretationConfigured: iching.interpretation !== null,
      models: {
        '3b': iching.models['3b'],
        '7b': iching.models['7b'],
      },
      chat: {
        available: chat !== null,
        model: chat?.model ?? null,
      },
      dailyFortune: {
        available: daily.available,
        model: daily.model,
      },
      decision: {
        available: decision.available,
        model: decision.model,
      },
      tarot: {
        available: tarot.available,
        interpretationAvailable: tarot.interpretationAvailable,
        model: tarot.model,
      },
      bazi: {
        available: bazi.available,
        interpretationAvailable: bazi.interpretationAvailable,
        model: bazi.model,
      },
    });
  });

  app.all('/api/health', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET');
    res.status(405).json({
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed; use GET' },
    });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    try {
      if (!chat) {
        res.status(503).json({
          error: { code: 'CHAT_NOT_CONFIGURED', message: 'Chat model is not configured' },
        });
        return;
      }
      const body = req.body as { messages?: unknown; method?: unknown };
      if (!Array.isArray(body?.messages) || body.messages.length === 0) {
        res.status(400).json({
          error: { code: 'INVALID_REQUEST_BODY', message: 'messages must be a non-empty array' },
        });
        return;
      }
      const messages = body.messages.slice(-12).map((item) => {
        const record = item as { role?: unknown; content?: unknown };
        if (
          (record.role !== 'user' && record.role !== 'assistant') ||
          typeof record.content !== 'string'
        ) {
          throw new Error('invalid message');
        }
        return {
          role: record.role as 'user' | 'assistant',
          content: record.content.slice(0, 2000),
        };
      });
      if (messages.some((item) => !item.content.trim())) throw new Error('empty message');
      const method = typeof body.method === 'string' ? body.method : undefined;
      const reply = await chat.reply(messages, method);
      res.status(200).json({ ok: true, data: reply });
    } catch (error) {
      if (error instanceof Error && error.message === 'invalid message') {
        res.status(400).json({
          error: { code: 'INVALID_REQUEST_BODY', message: 'Invalid chat messages' },
        });
        return;
      }
      if (error instanceof AgentUnavailableError) {
        res.status(409).json({
          error: {
            code: 'AGENT_UNAVAILABLE',
            message: error.message,
            details: { agentKey: error.agentKey },
          },
        });
        return;
      }
      console.error('[api] chat error:', error instanceof Error ? error.name : 'unknown');
      res.status(502).json({
        error: { code: 'CHAT_UNAVAILABLE', message: 'Chat model is temporarily unavailable' },
      });
    }
  });

  app.use('/api/iching', createIChingRouter(iching));
  app.use('/api/daily-fortune', createDailyRouter(daily));
  app.use('/api/decision', createDecisionRouter(decision));
  app.use('/api/algorithms', createAlgorithmsRouter());
  app.use('/api/tarot', createTarotRouter(tarot));
  app.use('/api/bazi', createBaziRouter(bazi));

  app.use((_req: Request, res: Response) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    if (isAppError(error)) {
      res.status(error.statusCode).json(error.toPayload());
      return;
    }

    if (isBodyParserError(error)) {
      if (error.type === 'entity.parse.failed') {
        res.status(400).json({
          error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' },
        });
        return;
      }
      if (error.type === 'entity.too.large') {
        res.status(413).json({
          error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large' },
        });
        return;
      }
    }

    console.error('[api] unhandled error:', error instanceof Error ? error.name : 'unknown');
    const appError = new AppError('INTERNAL_ERROR', 'Internal server error', 500);
    res.status(appError.statusCode).json(appError.toPayload());
  };
  app.use(errorHandler);

  return app;
}
