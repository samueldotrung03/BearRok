// Proves app code can import a kit component. Typecheck resolves this import to the
// declarations emitted by tsconfig.kit.json, under the app's own strict options.
// Vite still bundles the kit source through the @/ alias.
import { describe, expect, it } from 'vitest';
import { GlassButton } from '@/components/liquid-glass';

describe('liquid glass kit', () => {
  it('imports a kit component from app code', () => {
    expect(typeof GlassButton).toBe('function');
  });
});
