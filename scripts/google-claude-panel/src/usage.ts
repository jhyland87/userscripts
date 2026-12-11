import { getProp } from '@userscripts/lib/guards';

/** Tokens one answer cost. */
export interface TokenUsage {
  readonly inputTokens: number;
  readonly outputTokens: number;
}

/**
 * Type guard for a token count.
 * @param value - Any value.
 * @returns `true` for a finite, non-negative number.
 */
function isTokenCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/**
 * Type guard for a {@link TokenUsage}, e.g. one read back from the answer cache.
 * @param value - Any value.
 * @returns `true` when both counts are present.
 * @example
 * ```typescript
 * isTokenUsage({ inputTokens: 40, outputTokens: 120 }); // true
 * isTokenUsage({ inputTokens: 40 }); // false
 * ```
 */
export function isTokenUsage(value: unknown): value is TokenUsage {
  return (
    isTokenCount(getProp(value, 'inputTokens')) && isTokenCount(getProp(value, 'outputTokens'))
  );
}

/**
 * Read the `usage` object of a Messages API response or stream event.
 * @param usage - The raw `usage` value.
 * @param previous - Counts seen earlier in a stream, kept where this event has none.
 * @returns The counts found, each `undefined` when never reported.
 * @example
 * ```typescript
 * readUsage({ input_tokens: 40, output_tokens: 120 }); // { inputTokens: 40, outputTokens: 120 }
 * ```
 */
export function readUsage(usage: unknown, previous: Partial<TokenUsage> = {}): Partial<TokenUsage> {
  const input: unknown = getProp(usage, 'input_tokens');
  const output: unknown = getProp(usage, 'output_tokens');
  return {
    ...previous,
    ...(isTokenCount(input) && { inputTokens: input }),
    ...(isTokenCount(output) && { outputTokens: output }),
  };
}

/**
 * Footer text for an answer's model and token usage.
 * @param model - The model that answered, when known.
 * @param usage - Its token usage, when known.
 * @returns e.g. `claude-sonnet-4-5 · 160 tokens`; empty when neither is known.
 * @example
 * ```typescript
 * formatUsage('claude-sonnet-4-5', { inputTokens: 40, outputTokens: 120 }); // 'claude-sonnet-4-5 · 160 tokens'
 * ```
 */
export function formatUsage(model?: string, usage?: TokenUsage): string {
  const parts = model ? [model] : [];
  if (usage) {
    const total = usage.inputTokens + usage.outputTokens;
    parts.push(`${total.toLocaleString('en-US')} tokens`);
  }
  return parts.join(' · ');
}
