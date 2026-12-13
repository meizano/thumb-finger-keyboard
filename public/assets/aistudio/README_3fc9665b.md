# Coding agent guides

How to give instructions to Claude Code and OpenCode for the thesis repos.

| File | Read it when |
| --- | --- |
| `Claude_Code_Guide.md` | You work in Claude Code (terminal, VS Code or the Claude app) |
| `OpenCode_Guide.md` | You work in OpenCode |
| `AGENTS_template.md` | You set up a new repo, or tidy an existing one |

## One rule for both tools

Write the project instructions once, in `AGENTS.md`, and point `CLAUDE.md` at it.

```
repo/
  AGENTS.md    the real instructions (read by OpenCode)
  CLAUDE.md    one line: @AGENTS.md   (read by Claude Code)
```

- OpenCode reads `AGENTS.md`. It reads `CLAUDE.md` only in a directory that has no `AGENTS.md`.
- Claude Code reads `CLAUDE.md`. If a `CLAUDE.md` exists, it ignores `AGENTS.md` unless `CLAUDE.md` imports it.
- A `CLAUDE.md` containing only `@AGENTS.md` makes both tools read the same text. `semg-acquisition` already does this.

If the two files hold different text, the two tools follow different rules. Keep all content in `AGENTS.md`.

## The thesis repos

| Repo | Role |
| --- | --- |
| semg-device | Firmware: acquisition build and inference build (keyboard, mouse) |
| semg-acquisition | Recording app, bridge, database, export |
| semg-pp-ml | Preprocessing, training, int8 export |
| thumb-finger-typing | WebXR typing test (WPM, TER, KSPC) |
| semg-dataset | Datasheet, loader, splits, link to archived data |

The plan, phases and handoff contracts are in `../Plan/TinyML_sEMG_Implementation_Plan.md` (this report folder).

## Sources

- Claude Code memory and AGENTS.md: https://code.claude.com/docs/en/memory.md
- Claude Code best practices: https://code.claude.com/docs/en/best-practices.md
- OpenCode instructions: https://opencode.ai/docs/instructions/
- OpenCode agents: https://opencode.ai/docs/agents/
- OpenCode commands: https://opencode.ai/docs/commands/
- OpenCode TUI: https://opencode.ai/docs/cli/tui/

Written 2 December 2026. Both tools change often; check the sources if something does not work as described.
