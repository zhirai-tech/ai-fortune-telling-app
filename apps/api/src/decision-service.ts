import { getModelGateway } from '../../../infrastructure/src/ai/model-gateway.js';
import { createDecisionService } from '../../../modules/decision/service.js';
import type { DecisionService } from '../../../modules/decision/types.js';
import type { IChingService } from './iching-service.js';

export function createDecisionApiService(iching: IChingService): DecisionService {
  const gateway = getModelGateway();
  const model = gateway.preferred(['7b', '3b']);
  const client = gateway.client;
  if (!client || !model) {
    return createDecisionService({
      engine: iching.engine,
      knowledge: iching.knowledge,
      client: null,
      model: null,
    });
  }
  return createDecisionService({
    engine: iching.engine,
    knowledge: iching.knowledge,
    client,
    model,
  });
}
