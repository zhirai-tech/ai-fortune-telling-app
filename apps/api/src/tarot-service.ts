import { getModelGateway } from '../../../infrastructure/src/ai/model-gateway.js';
import { createTarotService } from '../../../modules/tarot/service.js';
import type { TarotService } from '../../../modules/tarot/types.js';

export function createTarotApiService(): TarotService {
  const gateway = getModelGateway();
  const model = gateway.preferred(['7b', '3b']);
  return createTarotService({ client: gateway.client, model });
}
