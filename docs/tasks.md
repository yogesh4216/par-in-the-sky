# Tasks

The plan from December 24, with what became of it. A tick means that a test, a lab run or a look at the page has confirmed it. "Person:" means that a person has to do it, and nobody has done it yet unless it is ticked.

Task 1 was done by Junie in WebStorm. On December 29 the way of working changed: tasks 2 to 12 were done in a cloud session, the physics of task 2 and the hole of task 9 by Junie CLI, the rest by a second AI agent. `docs/log.md` has the details.

## Task 1. Skeleton

Build: Vite, TypeScript, Vitest and vite-plugin-singlefile. Scripts `dev`, `build`, `test`, and `check` (types, tests, build). Run configurations Play, Tests, Check and Booth file, stored as project files in `.idea/runConfigurations`. MIT licence, short README, empty `docs/log.md`. A GitHub workflow that runs `check` on every push and publishes `dist` to GitHub Pages.

These versions were tried together on December 24: vite 8.4.5, vitest 5.1.2, typescript 7.1.2, vite-plugin-singlefile 2.3.4, on Node 22.24.

- [x] `npm run check` passes.
- [x] `dist` holds one file. Opened from disk with the network off, it shows the title in the right font.
- [x] The published page opens.

## Task 2. Physics and holes

Build: `src/sim` from section 3 of the spec, the nine holes from section 4, recording and playing back from section 6.

- [x] All 63 reference shots match: same result, at most 2 ticks and 1 unit apart. They run against a copy of the original holes in the test folder.
- [x] All 3 reference races end on the same tick, with the same split times.
- [x] 10,000 random flicks: no invalid numbers, and every ball ends in the cup, at rest or back on its spot.
- [x] A test fails if `src/sim` uses any other maths function, the clock or `Math.random`.

## Task 3. Robots and the lab

Build: section 9 of the spec. `npm run lab` for the course, `npm run lab -- 5` for one hole. Use worker threads. Save a picture per hole that shows where balls stopped and fell.

- [x] The same seed gives the same table.
- [x] Middle race times over 200 races: typical 42 to 54 s, pro 29 to 38 s, beginner 63 to 85 s.
- [x] A full run takes under two minutes.
- [x] Rule C fails on hole 5. Leave it failing. It is the first job in task 9. (It failed with 10.6% in the whole course and 12.0% alone.)

## Task 4. Reading the flick

Build: section 5 of the spec.

- [x] 1,000 made-up hand movements, each sampled at 60, 125 and 1000 times a second. Against 1000: direction within 1 degree, power within 5% at 125 and within 8% at 60, for 95% of them.
- [x] No shot after: press and let go, a very slow drag, a press away from the ball, a double tap, a window resized during a press.
- [x] Exactly one shot after: a flick that leaves the window, a tap followed by a flick, two flicks in quick succession.

## Task 5. One full race

Build: section 2 of the spec without the crowd, and the look from section 10. A browser test with Playwright.

- [x] The browser test plays a whole race with real mouse events, and one with touch at phone size.
- [x] That race, played back from its recording, ends on the same tick.
- [x] 25 races in a row without a console error.
- [x] After 25 seconds without input the title is back.
- [ ] Person: play ten races. Does it feel like the test page?

## Task 6. The crowd

Build: section 6 of the spec, and the full end card.

- [x] 1,000 recorded robot races play back to the same tick, 1,000 of 1,000.
- [x] With 300 balls, 95% of frames need under 8 ms of work.
- [x] No name appears twice in 500 races.
- [x] The rank always says how many are robots.

## Task 7. Second screen and saved day

Build: sections 7 and 8 of the spec, without the golden ball and the day film.

- [x] With the network off, a race in one window shows live in the other. This also works for two windows opened from disk.
- [x] Reloading in the middle of a race loses only that race.
- [x] New day asks twice. Saving and loading a day file gives the same list.
- [ ] Person: read the second screen from five metres.

## Task 8. Booth file and judges' page

Build: the one-file build as the booth file. README section "At the booth": two monitors, full screen, sound, first start. On the web page, a button that opens the second screen. With `?selftest`, the page plays the 3 reference races on the original holes and shows whether they match.

- [x] With all network blocked: a full race, the second screen and a reload work.
- [x] `?selftest` passes in every browser you can get.
- [x] The file is under 2 MB.

From here on there is always something that could be submitted.

## Task 9. The lab as Junie's own tool

Build: `tools/lab-server.ts`, a local MCP server with three tools: `test_hole`, `test_course`, and `show_hole`, which returns the picture. Tried on December 24: @modelcontextprotocol/sdk 1.32.3. `.junie/mcp/mcp.json`:

```json
{ "mcpServers": { "robot-lab": { "command": "node", "args": ["tools/lab-server.ts"] } } }
```

A skill in `.junie/skills/fix-a-hole/SKILL.md`: test the hole, look at the picture, change one thing in its file in `src/holes`, test again. At most five rounds. Then report before and after, and run the whole course once.

- [x] In a new session, "Hole 5 fails rule C, fix it" makes Junie call the tools without being told how.
- [x] Hole 5 passes rule C, and all other rules still pass.
- [ ] Person: play the new hole 5. Is it still fun?
- [ ] Person: record the screen while Junie does this first job. Not done: Junie ran in the cloud. Every test wrote its numbers and its picture to a file, so the video can show the real run. Junie CLI's own record of the job is in [`docs/junie`](junie/2-hole-5.md).

If Junie can't reach the server within an hour, let the skill run `npm run lab -- 5` in the terminal and move on.

## Task 10. Day report and hole fixes

Build: `npm run report -- jan-5.day.json`. One line per hole: visitors, middle time, moved on, fell at least once, holes in one, where most falls happened. It names the two worst holes. People and robots are never mixed in one number.

Then use the day file from the second playtest and let Junie fix the two worst holes with the skill. Put the numbers before and after in the log. **Not done: there was no second playtest.** The report is ready for one.

- [x] A test day with known races gives the right report.
- [x] All five course rules pass.
- [x] The course is frozen. From now on `src/holes` does not change, because recorded balls only fit the course they were played on.

## Task 11. Golden ball, day film, sound

Build: the rest of section 8, and the sounds from section 10.

- [x] The end card says correctly whether the visitor beat the golden ball.
- [x] The film runs with 300 balls, 95% of frames under 8 ms of work.
- [x] Sound off stays off after a reload.

## Task 12. Long run

Build: turn the browser test from task 5 into a robot that plays through the real page, race after race, with the clock sped up. It can run overnight.

- [x] 200 races in a row without a console error.
- [x] Memory grows by less than 1 MB per 100 races.
- [x] One hour at normal speed on GitHub's computers, in the engines of Chrome, Firefox and Safari.
- [ ] One hour at normal speed on the computer of the booth.
- [x] Kill the browser during race 201 and open it again: 200 races are still there.

## Task 13. Write-ups

Build: README for judges (the short version first, then how to try it in two minutes), `docs/method.md`, and `AI_SHOWCASE.md` from `docs/log.md`. Pack the balls recorded at the third playtest into the judges' page, with the players' permission, so judges race real people. **Not done: there was no third playtest.** The page shows robots in place of visitors and says so.

- [x] Every number can be found in the log, a lab run or a day file.
- [x] Results of robots and people are kept apart.
- [x] They say what was made with a second AI agent.
- [x] `npm run check` passes on a fresh copy of the repository.

## Task 14. The film

Build: a film of less than three minutes that shows the real game on its screen, the second screen without a network, and what Junie did. A script makes it, so it can be made again after a change (`video/README.md`).

- [x] It is shorter than three minutes: 2:21.
- [x] It shows only the real pages and real numbers. Where robots play the visitors, it says so.
- [x] Everything in it is our own or free to use: pictures, music, sounds, fonts, voice.
- [x] Person: put it on YouTube, and put the link into the README. It is here: https://youtu.be/tS90vaqnh9g
