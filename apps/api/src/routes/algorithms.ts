import { Router, type Request, type Response } from 'express';
import { ALGORITHMS } from '../../../../modules/algorithms/registry.js';

export function createAlgorithmsRouter(): Router {
  const router = Router();

  router.get('/', (_req: Request, res: Response) => {
    res.setHeader('cache-control', 'no-store');
    res.status(200).json({
      ok: true,
      data: {
        algorithms: ALGORITHMS,
      },
    });
  });

  router.all('/', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET');
    res.status(405).json({
      error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed; use GET' },
    });
  });

  return router;
}
