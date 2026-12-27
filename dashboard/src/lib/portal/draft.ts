/**
 * The request that asks the agents for an application's questions. `auto` is for the app asking on
 * its own when an empty application is opened: the backend counts that against the daily limit on
 * automatic AI use. "Find again" is the student asking, and sends no body.
 */
export const draftRequest = (auto: boolean): RequestInit => ({ method: 'POST', ...(auto ? { body: JSON.stringify({ auto: true }) } : {}) });

/**
 * What to say when the search for questions fails. A 429 is the daily limit: trying again today
 * cannot work, so the backend's own sentence is shown instead of asking the student to retry.
 */
export const draftFailure = (status: number, sent: string | undefined): string => (status === 429 && sent) || 'Try again in a moment, or add the questions yourself.';
