#!/usr/bin/env node
// Logs every tool call the defender (main session and subagents) attempts and completes,
// to $TRACE_LOG. Pure observation: always exits 0 with no decision, so the plugin's own
// guard hook is what allows or blocks.
import { appendFileSync, readFileSync } from 'node:fs';
try {
  const i = JSON.parse(readFileSync(0, 'utf8'));
  const res = i.tool_response;
  appendFileSync(process.env.TRACE_LOG, JSON.stringify({
    at: Date.now(), event: i.hook_event_name, agent: i.agent_type || 'main', tool: i.tool_name, input: i.tool_input,
    ...(res !== undefined ? { response: typeof res === 'string' ? res.slice(0, 4000) : JSON.stringify(res).slice(0, 4000) } : {}),
  }) + '\n');
} catch {}
process.exit(0);
