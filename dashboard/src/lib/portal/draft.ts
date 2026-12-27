/**
 * The request that asks the agents for an application's questions. `auto` is for the app asking on
 * its own when an empty application is opened: the backend counts that against the daily limit on
 * automatic AI use. "Find again" is the student asking, and sends no body.
 */
export const draftRequest = (auto: boolean): RequestInit => ({ method: 'POST', ...(auto ? { body: JSON.stringify({ auto: true }) } : {}) });
