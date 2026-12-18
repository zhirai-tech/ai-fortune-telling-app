import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';

export const MIGRATION_FILE_PATTERN = /^(\d{4})_([a-z0-9_]+)\.sql$/;

export type MigrationFile = Readonly<{
  version: string;
  name: string;
  file: string;
}>;

export class MigrationConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MigrationConfigError';
  }
}

export function parseMigrationFileName(fileName: string): MigrationFile {
  const match = MIGRATION_FILE_PATTERN.exec(fileName);
  if (!match) {
    throw new MigrationConfigError(
      `Invalid migration file name "${fileName}". Expected NNNN_lower_snake_case.sql`,
    );
  }
  const [, version, name] = match;
  if (!version || !name) {
    throw new MigrationConfigError(`Invalid migration file name "${fileName}"`);
  }
  return { version, name, file: fileName };
}

export function discoverMigrations(directory: string): MigrationFile[] {
  const absolute = path.resolve(directory);
  const stats = statSync(absolute);
  if (!stats.isDirectory()) {
    throw new MigrationConfigError(`Migration path is not a directory: ${absolute}`);
  }

  const files = readdirSync(absolute)
    .filter((file) => file.endsWith('.sql'))
    .sort();

  const migrations = files.map(parseMigrationFileName);
  const versions = new Set<string>();
  for (const migration of migrations) {
    if (versions.has(migration.version)) {
      throw new MigrationConfigError(`Duplicate migration version: ${migration.version}`);
    }
    versions.add(migration.version);
  }
  return migrations;
}
