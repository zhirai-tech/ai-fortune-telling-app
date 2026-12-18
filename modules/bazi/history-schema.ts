import type { BaziChart } from './types.js';
import {
  CURRENT_BAZI_SCHEMA_VERSION as SHARED_CURRENT_VERSION,
  CORE_BAZI_FIELDS as SHARED_CORE_FIELDS,
  CURRENT_BAZI_FIELDS as SHARED_CURRENT_FIELDS,
  SUPPORTED_BAZI_SCHEMA_VERSIONS as SHARED_SUPPORTED_VERSIONS,
  inspectBaziHistorySchema as inspectSharedBaziHistorySchema,
  isBaziChartSchemaCurrent as sharedIsBaziChartSchemaCurrent,
} from '../../shared/bazi-schema.js';

export type BaziSchemaClassification =
  | 'current'
  | 'legacy-compatible'
  | 'legacy-partial'
  | 'legacy-incomplete'
  | 'malformed'
  | 'unsupported-version';

export interface BaziSchemaIssue {
  readonly id: string;
  readonly severity: 'error' | 'warning' | 'info';
  readonly field: string;
  readonly message: string;
  readonly actual: unknown;
  readonly expected: unknown;
}

export interface BaziHistorySchemaResult {
  readonly classification: BaziSchemaClassification;
  readonly declaredVersion: number | null;
  readonly currentVersion: number;
  readonly supportedVersions: readonly number[];
  readonly safeToRead: boolean;
  readonly issues: readonly BaziSchemaIssue[];
  readonly missingFields: readonly string[];
  readonly typeErrors: readonly string[];
  readonly checkedFields: readonly string[];
  readonly summary: string;
}

/**
 * Schema rules live in shared/bazi-schema.js and are loaded by both Node and
 * the browser. This module only exports typed server-side wrappers.
 */
export const CURRENT_BAZI_SCHEMA_VERSION: number = SHARED_CURRENT_VERSION;
export const SUPPORTED_BAZI_SCHEMA_VERSIONS: readonly number[] = [...SHARED_SUPPORTED_VERSIONS];
export const CORE_BAZI_FIELDS: readonly string[] = [...SHARED_CORE_FIELDS];
export const CURRENT_BAZI_FIELDS: readonly string[] = [...SHARED_CURRENT_FIELDS];

export function inspectBaziHistorySchema(record: unknown): BaziHistorySchemaResult {
  return inspectSharedBaziHistorySchema(record) as BaziHistorySchemaResult;
}

export function isBaziChartSchemaCurrent(chart: BaziChart): boolean {
  return sharedIsBaziChartSchemaCurrent(chart);
}
