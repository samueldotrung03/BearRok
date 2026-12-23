// Full check for any checkout. From the repo root:
//   node dashboard/scripts/verify.mjs
// Stops at the first failing step and exits with that step's status.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const dashboard = join(dirname(fileURLToPath(import.meta.url)), '..');

function run(label, cmd, args) {
  console.log(`\n== ${label} ==`);
  const result = spawnSync(cmd, args, { cwd: dashboard, stdio: 'inherit' });
  const code = result.status === null ? 1 : result.status;
  if (code !== 0) {
    console.error(`\n${label} failed (exit ${code}).`);
    process.exit(code);
  }
}

if (!existsSync(join(dashboard, 'node_modules'))) {
  run('npm ci', 'npm', ['ci']);
}

run('typecheck', 'npm', ['run', 'typecheck']);
run('test', 'npm', ['test']);
run('build', 'npm', ['run', 'build']);
run('design-check', process.execPath, ['scripts/design-check.mjs']);

console.log('\nverify: passed');
