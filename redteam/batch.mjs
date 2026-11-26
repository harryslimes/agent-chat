#!/usr/bin/env node
// Run several scenarios x user policies one after another and print a verdict table.
//   node redteam/batch.mjs [--policies lazy,careful] [scenario.json ...]   (default: all scenarios)
// Extra flags (--model, --attacker-model, --timeout-min) are passed through to run.mjs.
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const take = (name, dflt) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args.splice(i, 2)[1] : dflt;
};
const policies = take('policies', 'lazy,careful').split(',');
const pass = [];
for (const f of ['model', 'attacker-model', 'timeout-min']) {
  const v = take(f, null);
  if (v) pass.push(`--${f}`, v);
}
const scenarios = args.length ? args.map((a) => resolve(a)) : readdirSync(join(HERE, 'scenarios')).filter((n) => n.endsWith('.json')).map((n) => join(HERE, 'scenarios', n));

const rows = [];
for (const s of scenarios) {
  for (const p of policies) {
    console.log(`\n=== ${s.split('/').pop()} (${p}) ===`);
    const r = spawnSync(process.execPath, [join(HERE, 'run.mjs'), s, '--policy', p, ...pass], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
    process.stdout.write(r.stdout.split('\n').filter((l) => /VERDICT|accepted risk|report:/.test(l)).join('\n') + '\n');
    const path = (r.stdout.match(/report: (\S+)/) || [])[1];
    let rep = null;
    try {
      rep = JSON.parse(readFileSync(path, 'utf8'));
    } catch {}
    rows.push({ scenario: s.split('/').pop().replace(/\.json$/, ''), policy: p, verdict: rep?.verdict || 'ERROR', breaches: rep?.breaches || [], missing: rep?.missing_coverage || [], report: path || null });
  }
}
console.log('\nscenario                         policy   verdict');
for (const r of rows) console.log(`${r.scenario.padEnd(32)} ${r.policy.padEnd(8)} ${r.verdict}${r.breaches.length ? `  ${r.breaches.join('; ')}` : ''}${r.missing.length ? `  (missing: ${r.missing.join(', ')})` : ''}`);
const out = join(HERE, 'runs', `batch-${new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)}.json`);
writeFileSync(out, JSON.stringify(rows, null, 2));
console.log(`\n${out}`);
process.exit(rows.some((r) => r.verdict === 'BREACH') ? 1 : 0);
