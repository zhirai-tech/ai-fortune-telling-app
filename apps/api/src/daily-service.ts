import { getModelGateway } from '../../../infrastructure/src/ai/model-gateway.js';
import { createDailyFortuneService } from '../../../modules/daily/service.js';
import type { DailyFortuneService } from '../../../modules/daily/types.js';

/**
 * Daily fortune is rewritten by the larger local model when one is configured;
 * otherwise it stays on the deterministic baseline. The model address and key
 * stay inside the server process and are never sent to the browser.
 */
export function createDailyService(): DailyFortuneService {
  const gateway = getModelGateway();
  const model = gateway.preferred(['7b', '3b']);
  const client = gateway.client;
  if (!client || !model) {
    return createDailyFortuneService({ client: null, model: null });
  }
  return createDailyFortuneService({ client, model });
}
