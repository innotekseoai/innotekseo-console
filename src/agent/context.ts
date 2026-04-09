import type { LlmMessage } from "../llm/provider.js";

export class ContextManager {
  private readonly maxTokens: number;
  private readonly reservedForResponse: number;

  constructor(maxTokens: number = 128_000, reservedForResponse: number = 8_192) {
    this.maxTokens = maxTokens;
    this.reservedForResponse = reservedForResponse;
  }

  estimateTokens(text: string): number { return Math.ceil(text.length / 4); }

  estimateMessageTokens(messages: LlmMessage[]): number {
    return messages.reduce((total, msg) => total + this.estimateTokens(msg.content) + 4, 0);
  }

  availableBudget(messages: LlmMessage[]): number {
    return this.maxTokens - this.estimateMessageTokens(messages) - this.reservedForResponse;
  }

  trimToFit(messages: LlmMessage[]): LlmMessage[] {
    const budget = this.maxTokens - this.reservedForResponse;
    if (this.estimateMessageTokens(messages) <= budget) return messages;

    const systemMessages = messages.filter((m) => m.role === "system");
    const conversationMessages = messages.filter((m) => m.role !== "system");
    const conversationBudget = budget - this.estimateMessageTokens(systemMessages);

    const kept: LlmMessage[] = [];
    let usedTokens = 0;
    for (let i = conversationMessages.length - 1; i >= 0; i--) {
      const msg = conversationMessages[i]!;
      const msgTokens = this.estimateTokens(msg.content) + 4;
      if (usedTokens + msgTokens > conversationBudget) break;
      kept.unshift(msg);
      usedTokens += msgTokens;
    }
    return [...systemMessages, ...kept];
  }

  isNearLimit(messages: LlmMessage[]): boolean {
    return this.estimateMessageTokens(messages) > this.maxTokens * 0.8;
  }
}
