import { getModelGateway } from '../../../infrastructure/src/ai/model-gateway.js';
import { createBaziService } from '../../../modules/bazi/service.js';
import type { BaziService } from '../../../modules/bazi/types.js';

export function createBaziApiService(): BaziService {
  const gateway = getModelGateway();
  const model = gateway.preferred(['7b', '3b']);
  return createBaziService({ client: gateway.client, model });
}
