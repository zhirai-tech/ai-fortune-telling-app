import { createIChingEngine } from '../../../modules/iching/engine/engine.js';
import { buildHexagramIndex } from '../../../modules/iching/engine/hexagram-index.js';
import type { IChingEngine } from '../../../modules/iching/engine/types.js';
import { createInterpretationService } from '../../../modules/iching/agent/service.js';
import type { InterpretationService } from '../../../modules/iching/agent/types.js';
import { getModelGateway } from '../../../infrastructure/src/ai/model-gateway.js';
import { createKnowledgeService } from '../../../modules/iching/knowledge/query.js';
import type { IChingKnowledgeService } from '../../../modules/iching/knowledge/query-types.js';
import { loadDataset } from '../../../modules/iching/knowledge/load.js';

export interface IChingService {
  readonly engine: IChingEngine;
  readonly datasetVersion: string;
  readonly knowledge: IChingKnowledgeService;
  readonly interpretation: InterpretationService | null;
  readonly models: { readonly '3b': string | null; readonly '7b': string | null };
}

export function createIChingService(): IChingService {
  const gateway = getModelGateway();
  const dataset = loadDataset();
  const index = buildHexagramIndex(dataset.hexagramsZh);
  const knowledge = createKnowledgeService(dataset);
  const engine = createIChingEngine(index);
  const model3b = gateway.models['3b'];
  const model7b = gateway.models['7b'];
  const client = gateway.client;
  const interpretation =
    client && (model3b || model7b)
      ? createInterpretationService({
          engine,
          knowledge,
          client,
          model3b,
          model7b,
        })
      : null;
  return {
    engine,
    datasetVersion: dataset.manifest.version,
    knowledge,
    interpretation,
    models: gateway.models,
  };
}
