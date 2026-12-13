# Instructing Claude Code

Claude Code takes instructions from three places: what you type, instruction files it loads every session, and checks it can run. Files and prompts are read and usually followed. Anything that must happen every time needs a hook or permission rule, which the harness enforces.

## 1. The prompt

Say what Claude cannot see in the code: which file, what is wrong, and what "done" means.

| Instead of | Write |
| --- | --- |
| fix the export | The export interleaves raw and envelope columns. Change `app/lib/export.ts` so `r1..r6` are raw only, add a test, and run it. |
| add a loader | Add `data/acquisition_loader.py` that reads the semg-acquisition CSV described in `CONTRACT.md`. Write tests for labels and splits. Run `pytest` until it passes. |
| make the firmware | Follow Phase 6 in the plan. Start with the ring buffer and the 100 ms inference timer. No BLE yet. Build it and report flash and RAM use. |

- Type `@path/to/file` to put a file's contents in the prompt.
- Paste a screenshot or an error message instead of describing it.
- Claude reads requests conservatively. For the full version, say `be ambitious` and list what you expect (edge cases, error states, tests).
- If you have not decided yet: `Interview me until you could write the spec, then write it to SPEC.md.` Then start a fresh session that builds from `SPEC.md`.
- Phrases like "think step by step" are ordinary text. How hard Claude thinks is set by the effort level, not by wording.

## 2. Instruction files

| File | Scope | Use for |
| --- | --- | --- |
| `CLAUDE.md` or `.claude/CLAUDE.md` in the repo | This repo, shared via git | Test commands, decisions, gotchas |
| `CLAUDE.local.md` in the repo | This repo, only you (add to `.gitignore`) | Your COM port, local paths, test data |
| `~/.claude/CLAUDE.md` | All your projects | Personal preferences, e.g. your writing rules |
| `.claude/rules/*.md` | This repo, optionally limited to paths | Rules for one area, e.g. firmware only |

- Files in parent directories load at launch. Files in subdirectories load when Claude works there.
- `@path` inside a `CLAUDE.md` imports another file, e.g. `@AGENTS.md` or `@docs/CONTRACT.md`.
- Run `/init` to generate a first `CLAUDE.md`, then edit it.
- Keep each file under about 200 lines. Long files use more context and are followed less reliably. `semg-acquisition/AGENTS.md` is 343 lines; move the history parts into a separate doc.
- Only write what Claude cannot find by reading the repo: exact test commands, decisions made outside the repo, misleading code, and anything you corrected twice.
- If two instructions contradict each other, Claude may pick either. Review the files now and then.

For these repos: put the content in `AGENTS.md` and make `CLAUDE.md` one line, `@AGENTS.md`. See `AGENTS_template.md`.

## 3. Checks Claude can run

Give Claude something that returns pass or fail, and it can fix its own mistakes before stopping.

- In the prompt: `run pytest after, and keep going until it passes`.
- Ask for evidence: the command it ran and the output. "All tests pass" alone tells you little.
- Useful checks in these repos:
  - semg-pp-ml: `pytest`; the golden test comparing Python filters with `emg_dsp.h`
  - semg-device: the firmware build; golden vectors on the PC build of `lib/`
  - semg-acquisition: `npm run lint`, the bridge `/health` values
  - thumb-finger-typing: `npm test`
- For a rule that must never be broken, use a hook or a permission rule, not a `CLAUDE.md` line. Example: block edits to generated `model/*.h` files except by the export script.

## 4. Steering a session

| Control | Effect |
| --- | --- |
| `Esc` | Stop Claude mid-action and redirect; work so far is kept |
| `/rewind` (or `Esc` twice on an empty prompt) | Roll code and/or conversation back to an earlier prompt |
| `/clear` | Start fresh. After two failed corrections, clear and write a better prompt |
| `/btw` | Ask a side question without adding it to the history |
| `/rename name`, then `claude --resume name` | Name a multi-day session and pick it up later |
| `/context all` | Confirm which instruction files loaded |

Watch the first minute of a task and press `Esc` as soon as it drifts.

## 5. A typical work session

1. `cd` into one repo, start Claude Code.
2. Name the phase and task: `We are on Phase 1 of the plan. Task: acquisition loader. Read CONTRACT.md first.`
3. Give the check: `Done means pytest passes and the synthetic CSV trains end to end.`
4. Read the plan Claude proposes before it edits. For bigger tasks, ask for a plan first.
5. Review the diff and the test output. Commit yourself, or ask Claude to commit.
6. If Claude got something wrong twice, add one line to `AGENTS.md` so it does not happen again.

## Sources

- https://code.claude.com/docs/en/memory.md
- https://code.claude.com/docs/en/best-practices.md
