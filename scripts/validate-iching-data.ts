import path from 'node:path';
import { loadDataset } from '../modules/iching/knowledge/load.js';
import {
  validateChecksums,
  validateDataset,
  validateSourceDocuments,
} from '../modules/iching/knowledge/validate.js';

const directory = path.resolve('data/iching/v1');
const dataset = loadDataset(directory);
const structural = validateDataset(dataset);
const checksums = validateChecksums(directory);
const sources = validateSourceDocuments(directory);
const issues = [...structural.issues, ...checksums.issues, ...sources.issues];
const report = {
  ok: structural.ok && checksums.ok && sources.ok,
  counts: structural.counts,
  checksumFiles: checksums.counts.files,
  issues,
};
console.log(JSON.stringify(report, null, 2));
if (!report.ok) process.exit(1);
