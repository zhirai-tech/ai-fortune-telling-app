import { randomUUID } from 'node:crypto';
import type { ClarificationAnswer, DecisionMethod, DecisionRequest } from './types.js';

export interface DecisionSession {
  readonly id: string;
  revision: number;
  problem: string;
  context: string;
  options: readonly string[];
  method: DecisionMethod | 'auto';
  useIChing: boolean;
  askedQuestions: string[];
  answers: ClarificationAnswer[];
  skipped: boolean;
  updatedAt: number;
}

const TTL_MS = 45 * 60 * 1000;
const MAX_SESSIONS = 200;

export class DecisionSessionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly statusCode: number,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'DecisionSessionError';
  }
}

function snapshot(session: DecisionSession) {
  return {
    sessionId: session.id,
    revision: session.revision,
    problem: session.problem,
    context: session.context,
    options: [...session.options],
    method: session.method,
    useIChing: session.useIChing,
    askedQuestions: [...session.askedQuestions],
    answers: session.answers.map((item) => ({ ...item })),
    skipped: session.skipped,
  };
}

function sameOptions(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((value, index) => value === b[index]);
}

function contextFromAnswers(answers: readonly ClarificationAnswer[]): string {
  return answers.map((item) => `问：${item.question}\n答：${item.answer}`).join('\n');
}

export class DecisionSessionStore {
  private readonly sessions = new Map<string, DecisionSession>();

  constructor(
    private readonly ttlMs = TTL_MS,
    private readonly now: () => number = Date.now,
  ) {}

  private prune(): void {
    const now = this.now();
    for (const [id, session] of this.sessions) {
      if (now - session.updatedAt > this.ttlMs) this.sessions.delete(id);
    }
    if (this.sessions.size <= MAX_SESSIONS) return;
    const oldest = [...this.sessions.entries()].sort((a, b) => a[1].updatedAt - b[1].updatedAt);
    for (const [id] of oldest.slice(0, this.sessions.size - MAX_SESSIONS)) this.sessions.delete(id);
  }

  private create(request: DecisionRequest): DecisionSession {
    const id = randomUUID();
    const now = this.now();
    const session: DecisionSession = {
      id,
      revision: 1,
      problem: request.problem,
      context: request.context?.trim() ?? '',
      options: request.options?.map((item) => item.trim()).filter(Boolean) ?? [],
      method: request.method ?? 'auto',
      useIChing: Boolean(request.useIChing),
      askedQuestions: [],
      answers: request.clarifications ? request.clarifications.map((item) => ({ ...item })) : [],
      skipped: Boolean(request.skipClarification),
      updatedAt: now,
    };
    this.sessions.set(id, session);
    this.prune();
    return session;
  }

  resolve(request: DecisionRequest): DecisionSession {
    if (!request.sessionId) return this.create(request);

    const existing = this.sessions.get(request.sessionId);
    if (!existing || this.now() - existing.updatedAt > this.ttlMs) {
      if (existing) this.sessions.delete(existing.id);
      throw new DecisionSessionError(
        'SESSION_EXPIRED',
        'Decision session has expired; start a new analysis',
        410,
        { sessionId: request.sessionId },
      );
    }

    const changesContext =
      (request.problem !== undefined && request.problem !== existing.problem) ||
      (typeof request.context === 'string' && request.context.trim() !== existing.context) ||
      (request.options !== undefined &&
        !sameOptions(
          existing.options,
          request.options.map((item) => item.trim()).filter(Boolean),
        )) ||
      (request.method !== undefined && request.method !== existing.method) ||
      (request.useIChing !== undefined && request.useIChing !== existing.useIChing) ||
      Boolean(request.skipClarification) ||
      Boolean(request.clarifications?.length);

    if (request.revision === undefined && changesContext) {
      throw new DecisionSessionError(
        'SESSION_REVISION_REQUIRED',
        'revision is required when changing a decision session',
        428,
        { sessionId: existing.id, currentRevision: existing.revision },
      );
    }
    if (request.revision !== undefined && request.revision !== existing.revision) {
      throw new DecisionSessionError(
        'SESSION_REVISION_CONFLICT',
        'Decision session was updated by another request',
        409,
        snapshot(existing),
      );
    }

    let changed = false;
    if (request.problem && request.problem !== existing.problem) {
      existing.problem = request.problem;
      existing.askedQuestions = [];
      existing.answers = [];
      existing.skipped = false;
      changed = true;
    }
    if (typeof request.context === 'string' && request.context.trim() !== existing.context) {
      existing.context = request.context.trim();
      changed = true;
    }
    if (request.options) {
      const next = request.options.map((item) => item.trim()).filter(Boolean);
      if (!sameOptions(existing.options, next)) {
        existing.options = next;
        existing.askedQuestions = [];
        changed = true;
      }
    }
    if (request.method && request.method !== existing.method) {
      existing.method = request.method;
      changed = true;
    }
    if (typeof request.useIChing === 'boolean' && request.useIChing !== existing.useIChing) {
      existing.useIChing = request.useIChing;
      changed = true;
    }
    if (request.skipClarification && !existing.skipped) {
      existing.skipped = true;
      changed = true;
    }
    if (request.clarifications) {
      for (const answer of request.clarifications) {
        const question = answer.question.trim();
        const text = answer.answer.trim();
        if (!question || !text) continue;
        const index = existing.answers.findIndex((item) => item.question === question);
        if (index >= 0) {
          const prior = existing.answers[index];
          if (prior && prior.answer !== text) {
            existing.answers[index] = { question, answer: text };
            changed = true;
          }
        } else {
          existing.answers.push({ question, answer: text });
          changed = true;
        }
      }
    }

    if (changed) {
      existing.revision += 1;
      existing.updatedAt = this.now();
    }
    return existing;
  }

  contextFor(session: DecisionSession): string {
    return [session.context, contextFromAnswers(session.answers)].filter(Boolean).join('\n');
  }

  markAsked(session: DecisionSession, question: string): void {
    if (!session.askedQuestions.includes(question)) {
      session.askedQuestions.push(question);
      session.revision += 1;
      session.updatedAt = this.now();
    }
  }
}

export const decisionSessions = new DecisionSessionStore();
