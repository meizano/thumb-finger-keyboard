# Instructing OpenCode

OpenCode takes instructions from what you type, from `AGENTS.md` files, from extra instruction files listed in its config, and from saved commands. These notes follow the OpenCode V2 documentation.

## 1. The prompt

The same advice as for Claude Code applies: name the file, describe what is wrong, and say what "done" means, including the test to run. See section 1 of `Claude_Code_Guide.md` for examples from these repos.

In the OpenCode terminal interface:

- Type `@` to search for a file and attach it. Add a line range with `#`, e.g. `@src/auth.ts#20-45`.
- Type `!` at the start of an empty prompt to run a shell command. `Esc` leaves shell mode.
- Common commands: `/new`, `/sessions`, `/models`, `/agents`, `/undo`, `/redo`, `/editor`, `/btw`.

## 2. Instruction files

| File | Scope |
| --- | --- |
| `AGENTS.md` in a directory | That directory and below. A root file covers the whole repo |
| `~/.config/opencode/AGENTS.md` | All projects (your personal rules) |
| `CLAUDE.md` | Read only in a directory that has no `AGENTS.md` |
| `~/.claude/CLAUDE.md` | Read only if there is no `~/.config/opencode/AGENTS.md` |

- OpenCode loads the global file, then every `AGENTS.md` from the current folder up to the project root, and combines them. It does not resolve conflicts between them, so keep them consistent.
- `AGENTS.md` files in subfolders load when OpenCode reads a file or lists a folder there.
- Editing a root or global `AGENTS.md` during a session takes effect before the next prompt. Edits to nested files need a new session.
- OpenCode does not expand `@file` imports inside `AGENTS.md` the way Claude Code does. To load extra files, list them in the config (next section).
- To skip all `CLAUDE.md` files, set `OPENCODE_DISABLE_CLAUDE_CODE_PROMPT=1`.

## 3. Extra instruction files in config

In `opencode.json` (or `opencode.jsonc`) at the repo root:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "instructions": ["CONTRACT.md", "docs/*.md"]
}
```

- Entries can be relative paths, globs, `~/` paths, absolute paths or URLs.
- They load after the `AGENTS.md` files, in the listed order.
- Use this to load `CONTRACT.md` and your writing rules in every session.

## 4. Agents: Build and Plan

| Agent | What it does |
| --- | --- |
| Build | Default. Reads and edits files, runs commands |
| Plan | Explores and plans without editing project files |
| General | Subagent for research and multi-step work |
| Explore | Subagent that searches and reads without editing |

- Press `Shift+Tab` to cycle agents, or `Ctrl+X` then `A` to pick one.
- Use Plan first for anything larger than a small fix, then switch to Build to carry it out.
- Ask for a subagent in plain words, e.g. `Use the explore subagent to find where the CRC is checked.`
- Custom agents: a Markdown file in `.opencode/agents/<name>.md` (project) or `~/.config/opencode/agents/<name>.md` (global). Frontmatter holds settings such as `description`, `mode`, `model`; the body is the agent's instructions.

## 5. Saved commands

A Markdown file in `.opencode/commands/<name>.md` becomes `/name`.

```markdown
---
description: Run the golden filter test and explain any mismatch
agent: build
---

Run the golden-vector test comparing the Python filter with emg_dsp.h
for $ARGUMENTS. If it fails, show the largest error and where it occurs.
```

- `$ARGUMENTS` is everything typed after the command; `$1`, `$2` are single arguments.
- Global commands go in `~/.config/opencode/commands/`.
- `@path` inside a saved command stays plain text. Attach files when you run the command.

## 6. Checks and steering

- Give a pass/fail check in the prompt, as in `Claude_Code_Guide.md` section 3, and ask for the command output as evidence.
- `/undo` and `/redo` roll back or reapply changes.
- Start a `/new` session when a conversation has gone wrong twice, with a better first prompt.

## 7. Setup for these repos

1. Keep the instructions in `AGENTS.md` (see `AGENTS_template.md`). OpenCode reads it directly.
2. Keep `CLAUDE.md` as one line, `@AGENTS.md`. OpenCode ignores it because `AGENTS.md` exists; Claude Code follows the import.
3. Add `opencode.json` with `"instructions": ["CONTRACT.md"]` in repos that have a contract.
4. Put personal rules (writing rules, language) in `~/.config/opencode/AGENTS.md`.

## Sources

- https://opencode.ai/docs/instructions/
- https://opencode.ai/docs/agents/
- https://opencode.ai/docs/commands/
- https://opencode.ai/docs/cli/tui/
