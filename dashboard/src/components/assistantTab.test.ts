// Tab stays inside the Ask BearRok panel, except while another window is on top of it.
import { describe, expect, it } from 'vitest';
import { tabTarget } from './assistantTab.ts';

const items = ['close', 'ask', 'send'];

describe('tabTarget', () => {
  it('leaves Tab alone while another window is on top', () => {
    expect(tabTarget({ items, active: null, shift: false, otherWindow: true })).toBeNull();
    expect(tabTarget({ items, active: null, shift: true, otherWindow: true })).toBeNull();
  });

  it('wraps at both ends of the panel', () => {
    expect(tabTarget({ items, active: 'send', shift: false, otherWindow: false })).toBe('close');
    expect(tabTarget({ items, active: 'close', shift: true, otherWindow: false })).toBe('send');
  });

  it('brings focus back into the panel from the page', () => {
    expect(tabTarget({ items, active: null, shift: false, otherWindow: false })).toBe('close');
  });

  it('lets the browser move between controls inside the panel', () => {
    expect(tabTarget({ items, active: 'ask', shift: false, otherWindow: false })).toBeNull();
  });
});
