import type { ChatUsage } from '../iching/agent/types.js';
import type { KnowledgeSource } from '../iching/knowledge/query-types.js';

export const DECISION_TYPES = [
  'career',
  'business',
  'relationship',
  'finance',
  'location',
  'learning',
  'purchase',
  'health',
  'other',
] as const;

export type DecisionType = (typeof DECISION_TYPES)[number];

export const DECISION_METHODS = [
  'compare',
  'dilemma',
  'scenario',
  'self',
  'action',
  'iching',
] as const;

export type DecisionMethod = (typeof DECISION_METHODS)[number];

export type OptionSource = 'user' | 'suggested';

export interface DecisionOption {
  readonly label: string;
  readonly source: OptionSource;
}

export interface DecisionClarification {
  readonly question: string;
  readonly reason?: string;
}

export interface ClarificationAnswer {
  readonly question: string;
  readonly answer: string;
}

export interface DecisionRequest {
  readonly problem: string;
  readonly context?: string;
  readonly options?: readonly string[];
  readonly method?: DecisionMethod | 'auto';
  readonly useIChing?: boolean;
  readonly clarifications?: readonly ClarificationAnswer[];
  readonly skipClarification?: boolean;
  /** Optional session returned by a previous response. */
  readonly sessionId?: string;
  /** Optional optimistic-lock revision returned by the previous response. */
  readonly revision?: number;
}

export interface DecisionUnderstanding {
  readonly problem: string;
  readonly goal: string;
  readonly decisionType: DecisionType;
  readonly context: string;
  readonly options: readonly DecisionOption[];
  readonly constraints: readonly string[];
  readonly knownRisks: readonly string[];
  readonly unknowns: readonly string[];
  readonly reversibility: 'easy' | 'moderate' | 'hard' | 'unknown';
  readonly confidence: 'low' | 'medium' | 'high';
  readonly source: 'local';
}

export interface AnalyzedOption {
  readonly label: string;
  readonly summary: string;
  readonly gains: readonly string[];
  readonly costs: readonly string[];
  readonly risks: readonly string[];
  readonly fit: string;
  readonly reversibility: string;
  readonly unknowns: readonly string[];
}

export interface DecisionAction {
  readonly title: string;
  readonly detail: string;
  readonly verify?: string;
}

export interface KeyUnknown {
  readonly text: string;
  readonly kind: 'user_fact' | 'external' | 'assumption';
}

export interface DilemmaOption {
  readonly label: string;
  readonly bestCase: string;
  readonly worstCase: string;
  readonly opportunityCost: string;
  readonly givingUp: string;
  readonly acceptableIf: string;
}

export interface DilemmaAnalysis {
  readonly options: readonly DilemmaOption[];
  readonly thirdPaths: readonly string[];
  readonly nonNegotiables: readonly string[];
}

export interface ScenarioOption {
  readonly label: string;
  readonly optimistic: string;
  readonly base: string;
  readonly pessimistic: string;
  readonly assumptions: readonly string[];
  readonly triggers: readonly string[];
  readonly signals: readonly string[];
  readonly continueIf: string;
  readonly pauseIf: string;
  readonly exitIf: string;
}

export interface ScenarioAnalysis {
  readonly options: readonly ScenarioOption[];
  readonly sharedAssumptions: readonly string[];
}

export interface SelfExploration {
  readonly statedGoals: readonly string[];
  readonly concerns: readonly string[];
  readonly valueConflicts: readonly string[];
  readonly boundaries: readonly string[];
  readonly questions: readonly string[];
}

export interface ValidationItem {
  readonly assumption: string;
  readonly action: string;
  readonly signal: string;
  readonly decisionRule: string;
  readonly cost: string;
}

export interface ValidationAnalysis {
  readonly items: readonly ValidationItem[];
}

export interface DecisionBasis {
  readonly userProvided: readonly string[];
  readonly verified: readonly string[];
  readonly inferences: readonly string[];
  readonly assumptions: readonly string[];
  readonly unknowns: readonly string[];
  readonly unverifiedClaims: readonly string[];
}

export interface MethodPlanItem {
  readonly method: DecisionMethod;
  readonly role: string;
}

export interface DecisionAnalysis {
  readonly summary: string;
  readonly options: readonly AnalyzedOption[];
  readonly keyUnknowns: readonly KeyUnknown[];
  readonly recommendation: string;
  readonly actions: readonly DecisionAction[];
  readonly reviewQuestions: readonly string[];
  readonly facts: readonly string[];
  readonly inferences: readonly string[];
  readonly dilemma?: DilemmaAnalysis;
  readonly scenarios?: ScenarioAnalysis;
  readonly selfExploration?: SelfExploration;
  readonly validationPlan?: ValidationAnalysis;
  readonly basis: DecisionBasis;
  readonly methodPlan: readonly MethodPlanItem[];
}

export interface IChingCitation {
  readonly hexagramId: number;
  readonly hexagramName: string;
  readonly contentType: string;
  readonly position: number | null;
  readonly text: string;
  readonly verificationStatus: string;
  readonly sources: readonly KnowledgeSource[];
}

export interface DecisionIChing {
  readonly primary: {
    readonly id: number;
    readonly name: string;
    readonly binary: string;
    readonly upperTrigram: string;
    readonly lowerTrigram: string;
  };
  readonly relating: {
    readonly id: number;
    readonly name: string;
    readonly binary: string;
  };
  readonly changingLines: readonly number[];
  readonly citations: readonly IChingCitation[];
  readonly trigramNote: string;
  readonly reflection: string;
}

export interface DecisionResult {
  readonly status: 'needs_clarification' | 'analyzed';
  readonly understanding: DecisionUnderstanding;
  readonly recommendedMethods: readonly DecisionMethod[];
  readonly methods: readonly DecisionMethod[];
  readonly clarifications: readonly DecisionClarification[];
  readonly sessionId: string;
  readonly revision: number;
  readonly askedQuestions: readonly string[];
  readonly analysis?: DecisionAnalysis;
  readonly iching?: DecisionIChing;
  readonly meta: {
    readonly source: 'ai' | 'local';
    readonly model: string | null;
    readonly elapsedMs: number;
    readonly notes: readonly string[];
    readonly usage?: ChatUsage;
  };
  readonly disclaimer: string;
}

export interface DecisionService {
  readonly available: boolean;
  readonly model: string | null;
  analyze(request: DecisionRequest): Promise<DecisionResult>;
}
