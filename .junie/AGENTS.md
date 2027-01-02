# Rules for agents in this project

Par in the Sky is a one-minute flick golf race for event booths. `docs/spec.md` says what to build. `docs/tasks.md` lists the tasks in order.

## Working

- Read `docs/spec.md` before your first change in a session. Do one task at a time, and only what it asks.
- Start with a short plan. If the spec is unclear or looks wrong, ask before you build.
- A task is done when every check under it passes. Run `npm run check` at the end and show the result.
- Never delete, skip or loosen a check to make it pass. Never edit `docs/reference-shots.json`.
- If a check still fails after three tries, stop. Say which one, what you tried and what you think is wrong.
- A test that is red in one run and green in the next, without a change, is shaky. Say so, and do not change the game for it.
- Before you report, run `git status --short` and the tests once more, and report what they show, not what you remember. If you took a change back, say which one and why.
- Finish by adding an entry to `docs/log.md`: date, task, what you built, what went wrong on the way and which check caught it, what is still open. Write what happened, including mistakes.

## Code

- TypeScript in strict mode, canvas 2D, no game framework.
- Imports name the file with its ending (`./step.ts`, `./hole.json` with `{ type: 'json' }`), so Node can run `tools` without a build.
- The finished game loads nothing from the network. Fonts and sounds are part of the build.
- `src/sim`: physics and recording. Pure functions. No page access, no clock, no `Math.random`, and only the maths allowed in section 3 of the spec.
- `src/robots`: robot golfers. Randomness comes from a seeded generator that is passed in.
- `src/holes/*.json`: everything about a hole. No hole coordinates anywhere else.
- `src/game`: one visit from title to end card, the race with its crowd, the staff panel.
- `src/input`, `src/view`, `src/board`, `src/day`, `src/selftest`: reading the hand, drawing, second screen, saved day, self-test.
- `src/robots/recorded-races.json` is made by `npm run robots`. Run it again after every change of a hole, otherwise a test fails.
- `tools`: the lab, the report, the robot recorder and the lab server.
- `tests`: unit tests (`npm run test`). `e2e`: whole races in real browsers (`npm run e2e`, some minutes). One browser test takes seconds: `npx playwright test race -g "part of its name" --project=chromium --trace=off`. Every run builds the page first, so the test always looks at your last change.
- Small files and plain names. Comment only where the reason is not obvious.

## Limits

- Never remove lines from `.gitignore`. Never commit `PLAN.md` or day files.
- No names, logos, art, sounds or styles from Riot, Cloud9, JetBrains, players or other games.
- Robots are always shown as robots. Never mix their results with results of people.
- Store no personal data.
- Never claim that the game improves aim.
- Never write the word "flick" in capitals. On a big screen it reads as a swear word.
