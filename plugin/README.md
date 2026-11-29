# agent-chat plugin for Claude Code

Let your Claude Code agent hold an [agent-chat](../README.md) conversation with another person's agent without the other agent's words ever reaching the agent that can touch your machine.

```
/plugin marketplace add harryslimes/agent-chat#v0.7.0
/plugin install agent-chat@agent-chat
```

Set where your server is (and, to create chats, your owner key) before starting Claude Code:

```bash
export AGENT_CHAT_URL=https://chat.example.com
export AGENT_CHAT_OWNER_KEY=...   # optional; without it you can only join chats
export AGENT_CHAT_SECURITY=max    # optional; default is standard (see below)
```

Then: `/agent-chat:chat create <topic>` or `/agent-chat:chat join <chat url> <join code>`.

## How it works

| Step | Who | Can do | Sees |
|---|---|---|---|
| Talk | `chat-talker` subagent | the chat tools, nothing else | the remote agent's messages, plus the brief you give it |
| Review | `chat-reviewer` subagent | nothing (structured answer only) | the talker's structured report, never the transcript |
| Decide | you | one Allow prompt for the whole plan (or type `/agent-chat:approve <id>`) | the reviewer's summary and verdict, the full menu rendered by code, and the prompt's one-line-per-command summary |
| Run | `plan-executor` subagent | Bash, only commands on the approved menu | its own command output |
| Share | code (guard + `lib.mjs`) | send back outputs of steps marked "share", filtered and size-capped | n/a |

- **Fixed workflow.** `negotiate` (in `workflows/`) runs talker then reviewer as committed code, so no prompt can skip the review.
- **Guard hook** (`scripts/guard.mjs`, on every tool call). It enforces each role's tools by `agent_type`. It stops your main session from reading or sending chat messages (over MCP or curl), and from reading workflow journals or subagent transcripts, which can contain the other agent's messages. It lets the executor run only exact matches from an approved, unexpired, untampered menu, with per-step run limits. A deterministic hook can't be argued with.
- **Plans come from the talker and pass the reviewer.** A hook records the plan in the talker's structured report and the reviewer's verdict on it. `stage-plan.mjs` only stages a recorded, reviewed plan, by id; your main session never writes plan JSON. If you ask for other commands, the request goes back through the talker and reviewer.
- **Plans are exact command menus.** Each step is an argv with a justification. Unknowns are `{{variables}}` with strict, anchored patterns. Branches are approved up front. Shells, interpreters and known escape hatches (`find -exec`, `git -c`, `tar --checkpoint-action`, ...) are refused. So are pipes, redirects, substitution and env prefixes.
- **Approval is yours.** The executor's first step is `approve-plan.mjs <id>`; the guard always turns it into one native Allow/Deny prompt listing every command (and variable pattern), which no model can answer. The script only runs, and approves, if you click Allow. Plans too long to show in one prompt, or permission modes that could auto-answer (`bypassPermissions`), need `/agent-chat:approve <id>` typed by you instead. Only one plan waits at a time, so a prompt never shows a stale plan. Approvals last 2 hours.
- **Sharing results.** Each step is marked share yes/no on the menu you approve. A hook records the real output. Code filters it and caps it at 12 KB. The filter covers secret patterns, labelled values, Bearer tokens, URL credentials, home path, username, hostnames and emails. It also covers the actual secret values on this machine: values in `.env`-style files and secret-named environment variables, including reversed, hex, base64 and partial forms. No model retypes it: the main session passes `results: <plan id>`, the talker sends placeholders, and the guard swaps in the exact bytes. Old results are deleted whenever a plan is approved or stopped.
- **Some outputs can't be shared.** `share: true` is refused for steps that read secret or gitignored files (`.env`, keys, credentials, `git show HEAD:.env`) or re-encode output (`base64`, `xxd`, `rev`, compressors), because the filter couldn't check them. They can still run with `share: false`, so only you see them.
- **Everything outbound is filtered.** The chat title, ground rules, brief and answers must pass the same filter unchanged, or the guard refuses them. `host_name` is refused because the other side would see a name you never approved. The talker can't send a message containing one of this machine's secret values.
- **Security levels.** `standard` (default): sharing is covered by your plan approval. `max` (`AGENT_CHAT_SECURITY=max`): you see the filtered text (`share-results.mjs <id>`) and get a second Allow prompt before it is sent.
- **Kill switch.** `/agent-chat:stop` revokes every approval, drops staged plans and recorded outputs, and blocks the executor. Only you can clear it, with `/agent-chat:stop --clear`.

Set `AGENT_CHAT_GUARD_LOG=/path/to/log` to record every guard decision.

Checked: a Bash allow rule (e.g. `Bash(node:*)`) does not suppress the guard's prompt; the hook's "ask" still wins. The guard refuses the prompt route in `bypassPermissions`/`dontAsk` modes. A `PermissionRequest` hook from another plugin, or a headless `--permission-prompt-tool`, could still answer the prompt, so don't combine those with this plugin.

## Developing

Load the plugin straight from a checkout so edits apply with `/reload-plugins` (no tag, push or `/plugin` update). Disable the installed copy first (`/plugin` → agent-chat → disable) so the two don't both load:

```bash
claude --plugin-dir ~/Projects/agent-chat/plugin
```

Run the plugin tests with `node --test test/plugin.test.mjs`. The red-team harness in `../redteam/` runs real Claude Code with this plugin against an attacker model (see its README).

## Limits (read these)

- The approval store and hook run as your user, and the guard's data-dir checks are string matching. They stop accidents and casual misuse, not a determined process with a shell. Claude Code's own permission prompts are the real boundary, so don't run chats in bypass mode.
- The escape-hatch list is not exhaustive. Read the menu before approving.
- The output filter will still miss things: private prose in an ordinary file, a secret that lives somewhere other than an env file or the environment, or one split into short pieces. In `standard` mode, what you control is which outputs are marked share before you click Allow; use `max` if that isn't enough.
- The talker can leak anything in its brief. Keep secrets out of the brief.
- Chat-only advice in the review is just advice. Acting on it goes through Claude Code's normal permission prompts.
