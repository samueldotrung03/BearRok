import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const { dataFiles } = createRequire(import.meta.url)('../../electron/dataFiles.cjs') as {
  dataFiles: (folder: string) => Record<string, string>;
};
const repo = fileURLToPath(new URL('../../../', import.meta.url));

describe('where the desktop app keeps its data', () => {
  // The backend's own defaults sit beside its code. In the packaged app that is inside
  // BearRok.app, where an update erases them and a write breaks the app's signature.
  it('names a place for everything the backend would otherwise write beside its code', () => {
    const config = readFileSync(join(repo, 'backend/src/config.ts'), 'utf8');
    const besideCode = [...config.matchAll(/env\.([A-Z_]+) \?\? fileURLToPath\(new URL\('\.\.\/\.data\//g)].map((m) => m[1]!);
    expect(besideCode.length).toBeGreaterThan(0);
    expect(Object.keys(dataFiles('/data'))).toEqual(expect.arrayContaining(besideCode));
  });

  it("keeps every file in the app's own data folder", () => {
    for (const file of Object.values(dataFiles('/data'))) expect(file.startsWith(join('/data', '/'))).toBe(true);
  });

  it('hands those places to the backend it starts', () => {
    expect(readFileSync(join(repo, 'dashboard/electron/backend.cjs'), 'utf8')).toContain("...dataFiles(app.getPath('userData'))");
  });
});
