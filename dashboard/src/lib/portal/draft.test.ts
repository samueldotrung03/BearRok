import { describe, expect, it } from 'vitest';
import { draftRequest } from './draft';

describe('draftRequest', () => {
  it('says the app asked on its own, so the backend counts the call as automatic', () => {
    expect(draftRequest(true)).toEqual({ method: 'POST', body: '{"auto":true}' });
  });

  it('sends no body when the student asked', () => {
    expect(draftRequest(false)).toEqual({ method: 'POST' });
  });
});
