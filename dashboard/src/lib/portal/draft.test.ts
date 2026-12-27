import { describe, expect, it } from 'vitest';
import { draftFailure, draftRequest } from './draft';

describe('draftRequest', () => {
  it('says the app asked on its own, so the backend counts the call as automatic', () => {
    expect(draftRequest(true)).toEqual({ method: 'POST', body: '{"auto":true}' });
  });

  it('sends no body when the student asked', () => {
    expect(draftRequest(false)).toEqual({ method: 'POST' });
  });
});

describe('draftFailure', () => {
  const cap = "Today's limit for automatic AI use is reached. Automatic searches start again tomorrow.";
  const retry = 'Try again in a moment, or add the questions yourself.';

  it('shows the sentence the server sent on a 429, since trying again today cannot work', () => {
    expect(draftFailure(429, cap)).toBe(cap);
  });

  it('keeps the try-again line for every other failure', () => {
    expect(draftFailure(500, 'internal error')).toBe(retry);
    expect(draftFailure(404, 'application not found')).toBe(retry);
    expect(draftFailure(429, undefined)).toBe(retry);
    expect(draftFailure(0, undefined)).toBe(retry);
  });
});
