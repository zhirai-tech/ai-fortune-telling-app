import { loadDataset } from '../../modules/iching/knowledge/load.js';
import { buildHexagramIndex } from '../../modules/iching/engine/hexagram-index.js';
import { createIChingEngine } from '../../modules/iching/engine/engine.js';

export const dataset = loadDataset();
export const index = buildHexagramIndex(dataset.hexagramsZh);
export const engine = createIChingEngine(index);
