import type { IChingEngine, CastResult } from '../engine/types.js';
import type {
  IChingKnowledgeService,
  KnowledgeContentType,
  KnowledgeSource,
  KnowledgeText,
} from '../knowledge/query-types.js';
import type { VerificationStatus } from '../knowledge/types.js';

export type ModelKey = '3b' | '7b';

export interface ChatMessage {
  readonly role: 'system' | 'user' | 'assistant';
  readonly content: string;
}

export interface ChatUsage {
  readonly promptTokens?: number;
  readonly completionTokens?: number;
  readonly totalTokens?: number;
}

export interface ChatOptions {
  readonly maxTokens?: number;
  readonly temperature?: number;
  readonly responseFormat?: boolean;
  /** Low-cardinality operation label for safe model-call logs; never user content. */
  readonly label?: string;
}

export interface ChatResult {
  readonly content: string;
  readonly model: string;
  readonly usage?: ChatUsage;
  readonly elapsedMs: number;
  readonly finishReason?: string;
}

export interface ChatClient {
  chat(model: string, messages: readonly ChatMessage[], options?: ChatOptions): Promise<ChatResult>;
}

export interface ModelClientConfig {
  readonly baseUrl: string;
  readonly apiKey?: string;
  readonly timeoutMs: number;
  readonly fetchImpl?: typeof fetch;
}

export interface InterpretationRequest {
  readonly question: string;
  readonly throws: unknown;
  readonly model: ModelKey;
}

export interface InterpretationCitation {
  readonly datasetVersion: string;
  readonly hexagramId: number;
  readonly hexagramName: string;
  readonly contentType: KnowledgeContentType;
  readonly position: number | null;
  readonly text: string;
  readonly verificationStatus: VerificationStatus;
  readonly sources: readonly KnowledgeSource[];
  readonly revisionIds: readonly string[];
}

export interface InterpretationResult {
  readonly question: string;
  readonly hexagram: {
    readonly primary: { readonly id: number; readonly name: string; readonly binary: string };
    readonly relating: { readonly id: number; readonly name: string; readonly binary: string };
    readonly changingLines: readonly number[];
  };
  readonly classicalTexts: readonly InterpretationCitation[];
  readonly interpretation: {
    readonly plainExplanation: string;
    readonly questionAnalysis: string;
    readonly advice: string;
    readonly limitations: readonly string[];
  };
  readonly sourceSummary: {
    readonly datasetVersion: string;
    readonly selectedTextCount: number;
    readonly verificationStatuses: readonly VerificationStatus[];
  };
  readonly model: {
    readonly requested: ModelKey;
    readonly modelId: string;
    readonly actualModel: string;
    readonly usage?: ChatUsage;
    readonly elapsedMs: number;
  };
  readonly validation: {
    readonly jsonValid: boolean;
    readonly quoteCheck: 'pass' | 'unsupported_quotes';
    readonly unsupportedQuotes: readonly string[];
    readonly ignoredFields: readonly string[];
    readonly invalidHexagramMentions: readonly string[];
    readonly invalidLineMentions: readonly string[];
  };
  readonly disclaimer: string;
}

export interface FollowUpMessage {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface FollowUpRequest {
  readonly question: string;
  readonly followUp: string;
  readonly throws: unknown;
  readonly model: ModelKey;
  readonly messages: readonly FollowUpMessage[];
}

export interface FollowUpResult {
  readonly question: string;
  readonly followUp: string;
  readonly hexagram: InterpretationResult['hexagram'];
  readonly answer: string;
  readonly classicalTexts: readonly InterpretationCitation[];
  readonly model: InterpretationResult['model'];
  readonly disclaimer: string;
}

export interface InterpretationService {
  interpret(request: InterpretationRequest): Promise<InterpretationResult>;
  followUp?(request: FollowUpRequest): Promise<FollowUpResult>;
}

export interface InterpretationServiceConfig {
  readonly engine: IChingEngine;
  readonly knowledge: IChingKnowledgeService;
  readonly client: ChatClient;
  readonly model3b: string | null;
  readonly model7b: string | null;
}

export interface PromptContext {
  readonly question: string;
  readonly datasetVersion: string;
  readonly hexagram: InterpretationResult['hexagram'];
  readonly classicalTexts: readonly InterpretationCitation[];
  readonly missingContents: readonly { contentType: KnowledgeContentType; reason: string }[];
  readonly verificationStatuses: readonly VerificationStatus[];
  readonly sourceTexts: readonly KnowledgeText[];
}

export type ParsedModelOutput = {
  readonly plainExplanation: string;
  readonly questionAnalysis: string;
  readonly advice: string;
  readonly limitations: readonly string[];
  readonly ignoredFields: readonly string[];
  readonly rawContent: string;
};

export type CastForInterpretation = CastResult;
