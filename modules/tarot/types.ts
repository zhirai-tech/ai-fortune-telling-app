import type { TarotCard, TarotOrientation } from './cards.js';

export interface TarotSpreadPosition {
  readonly key: string;
  readonly label: string;
  readonly prompt: string;
}

export interface TarotSpread {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly positions: readonly TarotSpreadPosition[];
}

export interface TarotDrawnCard {
  readonly position: string;
  readonly positionLabel: string;
  readonly orientation: TarotOrientation;
  readonly card: TarotCard;
}

export interface TarotDraw {
  readonly id: string;
  readonly question: string;
  readonly spreadId: string;
  readonly spreadName: string;
  readonly drawnAt: string;
  readonly cards: readonly TarotDrawnCard[];
}

export interface TarotInterpretation {
  readonly drawId: string;
  readonly summary: string;
  readonly cards: readonly {
    readonly position: string;
    readonly positionLabel: string;
    readonly reading: string;
  }[];
  readonly advice: string;
  readonly limitations: readonly string[];
  readonly disclaimer: string;
  readonly model: {
    readonly modelId: string;
    readonly actualModel: string;
    readonly elapsedMs: number;
    readonly usage?: {
      readonly promptTokens?: number;
      readonly completionTokens?: number;
      readonly totalTokens?: number;
    };
  };
}

export interface TarotService {
  readonly available: boolean;
  readonly interpretationAvailable: boolean;
  readonly model: string | null;
  draw(question: string, spreadId?: string): TarotDraw;
  getDraw(id: string): TarotDraw | null;
  interpret(id: string): Promise<TarotInterpretation>;
}
