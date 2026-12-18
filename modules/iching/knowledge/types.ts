export type VerificationStatus = 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNVERIFIED' | 'REJECTED';

export interface HexagramZh {
  id: number;
  name: string;
  binary: string;
  judgment: string;
  lines: string[];
  useNine?: string;
  useSix?: string;
}

export interface HexagramEn {
  id: number;
  name: string;
  binary: string;
  judgment: string;
  lines: string[];
  useNine?: string | null;
  useSix?: string | null;
}

export interface ExtrasRecord {
  id: number;
  name: string;
  binary: string;
  tuan: string;
  xiang: string;
  wenyan: string;
}

export interface TrigramRecord {
  name: string;
  pinyin: string;
  nature: string;
  keywords: string[];
}

export interface NameRecord {
  binary: string;
  nameZh: string;
  nameShort: string;
  namePinyin: string;
  nameEn: string;
  namePinyinStatus: VerificationStatus;
  nameEnStatus: VerificationStatus;
  pinyinSource: string;
  englishSource: string;
}

export interface NamesFile {
  version: string;
  status: VerificationStatus;
  note: string;
  sources: Record<string, string>;
  entries: NameRecord[];
}

export interface Revision {
  id: string;
  sourceFile: string;
  fieldPath: string;
  before: string;
  after: string;
  reason: string;
  evidence: string;
  status: VerificationStatus;
}

export interface SourceFile {
  file: string;
  sha256: string;
  bytes: number;
}

export interface SourceManifest {
  datasetVersion: string;
  sourceRoot: string;
  files: SourceFile[];
  references: Record<string, string>;
}

export interface KnownIssue {
  code: string;
  field: string;
  description: string;
  status: VerificationStatus;
}

export interface DatasetManifest {
  datasetId: string;
  version: string;
  generatedBy: string;
  counts: Record<string, number>;
  verification: Record<string, VerificationStatus>;
  knownIssues: KnownIssue[];
  sourceManifest: string;
  revisions: string;
}

export interface Dataset {
  hexagramsZh: HexagramZh[];
  hexagramsEn: HexagramEn[];
  extrasZh: ExtrasRecord[];
  extrasEn: ExtrasRecord[];
  trigrams: Record<string, TrigramRecord>;
  names: NamesFile;
  manifest: DatasetManifest;
  revisions: Revision[];
  sourceManifest: SourceManifest;
}
