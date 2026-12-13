# AGENTS.md template

Copy the block below into `AGENTS.md` at the root of a repo and fill it in. Then create `CLAUDE.md` containing only:

```
@AGENTS.md
```

Keep the file under about 200 lines. Only include what an agent cannot find by reading the code.

---

```markdown
# <repo name>

Part of the thesis "Machine Learning-Based sEMG Finger-Palm Gesture
Classification for One-Handed Mixed Reality Text Input".
Plan and phases: Plan/TinyML_sEMG_Implementation_Plan.md in the thesis root folder (C:\Projects\semg)

## Role
<one or two sentences: what this repo does and which phase it serves>

## Commands
- Install: <command>
- Test (all): <command>
- Test (one file): <command>
- Build / lint: <command>

## Done means
- <the check that must pass, e.g. pytest passes and golden test error < 1e-4>
- Show the command and its output when you report a task as done.

## Contracts
- This repo produces: <contract, version, file>
- This repo consumes: <contract, version, from which repo>
- Do not change a contract format without bumping its version and saying so.

## Decisions (not visible in the code)
- <e.g. fs = 1000 Hz, window 200 ms, step 100 ms, 13 classes>
- <e.g. model at most 20,000 parameters, int8>

## Gotchas
- <e.g. never run prisma migrate reset>
- <e.g. A4/A5 are I2C pins; do not use them for anything else>

## Writing
- Follow writing_rules.md for any prose (README, docs, comments in English).
```

---

## Filled-in examples

### semg-pp-ml

```markdown
## Role
Preprocessing, training and int8 export for the sEMG gesture model (Phases 1-3, 5).

## Commands
- Install: pip install -e ".[dl,dev]"
- Test: pytest
- Train on synthetic data: semg train --dataset acquisition --set dataset.root=data/synthetic

## Done means
- pytest passes, including the golden test against semg-device/lib/emg_dsp.h.

## Contracts
- Consumes: acquisition export v1 (semg-acquisition CONTRACT.md)
- Produces: model_data.h, preproc_params.h, golden vectors (semg-device model/)

## Decisions
- fs 1000 Hz, window 200 samples, step 100, 13 classes (12 gestures + rest)
- Deployable preprocessing is causal: Butterworth -> notch -> Kalman. filtfilt, VMD and wavelet are offline only.
- Never split overlapping windows at random; split by repetition, session or subject.
- Model at most 20,000 parameters, full int8.
```

### semg-device

```markdown
## Role
Firmware for the XIAO nRF52840 Sense: acquisition/ streams raw sEMG, inference/ runs the model and acts as a BLE keyboard and mouse.

## Commands
- Build acquisition: <arduino-cli or west command>
- Build inference: <command>
- PC test of lib/: <command>

## Done means
- Both builds compile; PC golden test passes; report flash and RAM use.

## Contracts
- Produces: binary frame v1 (CONTRACT.md), HID key map P1-P9 -> 1-9, P10 -> Q, P11 -> 0, P12 -> W
- Consumes: model/*.h from semg-pp-ml (generated; do not edit by hand)

## Gotchas
- Sampling stays on TIMER + PPI + SAADC + DMA. Never use analogRead in a loop.
- Sensors on 3V3, never 5V.
```
