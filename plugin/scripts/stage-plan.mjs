#!/usr/bin/env node
// Stage a plan for approval. Only plans the talker proposed AND the reviewer assessed can be
// staged: the PostToolUse hook records both from their structured output, so the main
// session never writes or edits plan JSON. Staging grants nothing: the user approves with
// one Allow prompt raised when the executor runs the approval script, or by typing
// /agent-chat:approve <id>.
//   stage-plan.mjs              stage the newest proposed plan
//   stage-plan.mjs <plan id>    stage that one

import { join } from 'node:path';
import { clearPending, ensureDirs, PENDING, privateFileProblems, proposal, renderPlan, SECURITY, validatePlan, writeJson } from './lib.mjs';

const want = (process.argv[2] || '').trim();
if (want && !/^[0-9a-f]{12}$/.test(want)) {
  console.error('Usage: stage-plan.mjs [12-character plan id]. Plans come from the talker; there is no file input.');
  process.exit(1);
}
const p = proposal(want || undefined);
if (!p) {
  console.log(`No ${want ? `proposed plan ${want}` : 'proposed plan'} found (or it expired). Plans can only come from the talker's report: if the user wants commands run, rerun the negotiate workflow with that request as answers so the talker proposes them and the reviewer assesses them.`);
  process.exit(2);
}
const { plan, hash, review } = p.rec;
const id = hash.slice(0, 12);
if (!review) {
  console.log(`Plan ${id} has no reviewer verdict yet, so it can't be staged. Rerun the negotiate workflow round.`);
  process.exit(2);
}

const errs = [...validatePlan(plan), ...privateFileProblems(plan)];
if (errs.length) {
  console.log(`Plan ${id} cannot be approved as written:`);
  for (const e of errs) console.log(`  - ${e}`);
  console.log('\nAsk the talker for a revised plan (rerun the negotiate workflow with these problems as answers).');
  process.exit(2);
}

ensureDirs();
clearPending(id);
writeJson(join(PENDING, `${id}.json`), { hash, plan, review, staged_at: Date.now() });
console.log(renderPlan(plan, id, review));
console.log(`\nApprove: the executor's first step raises ONE Allow prompt for the whole plan (2 hours).`);
console.log(`Outputs marked "yes" go back to the other agent after code filtering${SECURITY === 'max' ? ', after a second Allow prompt (security: max)' : ''}.`);
console.log(`Or the user types:  /agent-chat:approve ${id}`);
