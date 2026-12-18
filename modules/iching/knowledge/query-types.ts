import type { Revision, VerificationStatus } from './types.js';

export type KnowledgeLanguage = 'zh' | 'en';

export type KnowledgeContentType =
  'judgment' | 'line' | 'tuan' | 'xiang' | 'wenyan' | 'useNine' | 'useSix';

export interface KnowledgeSource {
  readonly id: string;
  readonly label: string;
  readonly reference: string;
  readonly license?: string;
}

export interface KnowledgeText {
  readonly datasetVersion: string;
  readonly hexagramId: number;
  readonly hexagramName: string;
  readonly language: KnowledgeLanguage;
  readonly contentType: KnowledgeContentType;
  readonly position: number | null;
  readonly available: boolean;
  readonly text: string | null;
  readonly verificationStatus: VerificationStatus;
  readonly sources: readonly KnowledgeSource[];
  readonly revisionInfo: readonly Revision[];
}

export interface HexagramKnowledge {
  readonly datasetVersion: string;
  readonly hexagramId: number;
  readonly hexagramName: string;
  readonly binary: string;
  readonly upperTrigram: string;
  readonly lowerTrigram: string;
  readonly judgment: KnowledgeText;
  readonly lines: readonly KnowledgeText[];
  readonly commentary: {
    readonly tuan: KnowledgeText;
    readonly xiang: KnowledgeText;
    readonly wenyan: KnowledgeText;
  };
  readonly supplementary: {
    readonly useNine: KnowledgeText | null;
    readonly useSix: KnowledgeText | null;
  };
  readonly english: {
    readonly judgment: KnowledgeText;
    readonly lines: readonly KnowledgeText[];
    readonly commentary: {
      readonly tuan: KnowledgeText;
      readonly xiang: KnowledgeText;
      readonly wenyan: KnowledgeText;
    };
  };
  readonly texts: readonly KnowledgeText[];
}

export interface HexagramTexts {
  readonly datasetVersion: string;
  readonly hexagramId: number;
  readonly hexagramName: string;
  readonly texts: readonly KnowledgeText[];
}

export interface NameCandidate {
  readonly id: number;
  readonly nameZh: string;
  readonly nameShort: string;
}

export interface HexagramSummary {
  readonly id: number;
  readonly name: string;
  readonly nameShort: string;
}

export interface IChingKnowledgeService {
  readonly datasetVersion: string;
  listHexagramSummaries(): readonly HexagramSummary[];
  getHexagramById(id: number): HexagramKnowledge;
  getHexagramByName(name: string): HexagramKnowledge;
  getHexagramTexts(id: number): HexagramTexts;
  getLine(id: number, position: number, language?: KnowledgeLanguage): KnowledgeText;
  getCastKnowledge(
    primaryId: number,
    relatingId: number,
  ): {
    readonly primary: HexagramKnowledge;
    readonly relating: HexagramKnowledge;
  };
}
