// The limits that end a search: Grok's balance, a Claude or ChatGPT usage limit, and the daily cap on
// automatic work. Every call after the first would be refused the same way, so the first one ends the
// run with one clear reason instead of failing, retrying and timing out per agent.

export type LimitReason = 'balance' | 'provider limit' | 'daily cap';

export class RunLimitError extends Error {
  reason: LimitReason;

  constructor(reason: LimitReason, message: string) {
    super(message);
    this.name = 'RunLimitError';
    this.reason = reason;
  }
}

export const BALANCE_MESSAGE = 'Grok usage balance exhausted; top up to continue';

export class BalanceExhaustedError extends RunLimitError {
  constructor() {
    super('balance', BALANCE_MESSAGE);
    this.name = 'BalanceExhaustedError';
  }
}

export const DAILY_CAP_MESSAGE = "Today's limit for automatic AI use is reached. Automatic searches start again tomorrow.";

export const isDailyCap = (e: unknown): boolean => e instanceof RunLimitError && e.reason === 'daily cap';

/** True for the CLI's or the API's "out of credit" answers (HTTP 402, "usage balance exhausted"). */
export function isBalanceError(text: string): boolean {
  return /\b402\b|payment required|usage balance (is )?exhausted|insufficient (credits?|balance)|out of credits?/i.test(text);
}

const PROVIDER_LIMIT = /usage limit reached|usage_limit_reached|hit your (?:[\w.-]+ )?limit|(?:session|weekly|5-hour) limit reached/i;

/** True for Claude's or ChatGPT's "your plan's usage limit is reached" answers. */
export function isProviderLimit(text: string): boolean {
  return PROVIDER_LIMIT.test(text);
}

/**
 * The limit error for a command-line app's failure, or null for any other failure. The reason starts
 * at the line that says so: the app may repeat its settings and the prompt above it.
 */
export function providerLimit(text: string): RunLimitError | null {
  const line = text.split('\n').find(isProviderLimit);
  return line === undefined ? null : new RunLimitError('provider limit', line.trim().slice(0, 200));
}
