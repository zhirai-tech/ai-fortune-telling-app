export const CURRENT_BAZI_SCHEMA_VERSION: number;
export const SUPPORTED_BAZI_SCHEMA_VERSIONS: readonly number[];
export const CORE_BAZI_FIELDS: readonly string[];
export const CURRENT_BAZI_FIELDS: readonly string[];
export function inspectBaziHistorySchema(record: unknown): unknown;
export function checkBaziRecordForRead(record: unknown): {
  safe: boolean;
  reason: string | null;
  schema: unknown;
};
export function isBaziChartSchemaCurrent(chart: unknown): boolean;
