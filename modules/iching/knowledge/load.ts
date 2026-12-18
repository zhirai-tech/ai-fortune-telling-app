import { readFileSync } from 'node:fs';
import path from 'node:path';
import type {
  Dataset,
  DatasetManifest,
  ExtrasRecord,
  HexagramEn,
  HexagramZh,
  NamesFile,
  Revision,
  SourceManifest,
  TrigramRecord,
} from './types.js';

export const DEFAULT_DATA_DIR = path.resolve('data/iching/v1');

function readJson<T>(file: string): T {
  return JSON.parse(readFileSync(file, 'utf8')) as T;
}

export function loadDataset(directory = DEFAULT_DATA_DIR): Dataset {
  return {
    hexagramsZh: readJson<HexagramZh[]>(path.join(directory, 'hexagrams.zh.json')),
    hexagramsEn: readJson<HexagramEn[]>(path.join(directory, 'hexagrams.en.json')),
    extrasZh: readJson<ExtrasRecord[]>(path.join(directory, 'hexagrams.zh.extras.json')),
    extrasEn: readJson<ExtrasRecord[]>(path.join(directory, 'hexagrams.en.extras.json')),
    trigrams: readJson<Record<string, TrigramRecord>>(path.join(directory, 'trigrams.json')),
    names: readJson<NamesFile>(path.join(directory, 'names.json')),
    manifest: readJson<DatasetManifest>(path.join(directory, 'manifest.json')),
    revisions: readJson<Revision[]>(path.join(directory, 'REVISIONS.json')),
    sourceManifest: readJson<SourceManifest>(path.join(directory, 'source-manifest.json')),
  };
}
