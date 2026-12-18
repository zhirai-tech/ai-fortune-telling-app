export interface AgentDefinition {
  readonly key: string;
  readonly name: string;
  readonly title: string;
  readonly keywords: readonly string[];
  readonly tools: readonly string[];
  readonly available?: boolean;
  readonly systemPrompt: string;
}

export class AgentUnavailableError extends Error {
  constructor(
    public readonly agentKey: string,
    message = 'This agent is not available yet',
  ) {
    super(message);
    this.name = 'AgentUnavailableError';
  }
}
