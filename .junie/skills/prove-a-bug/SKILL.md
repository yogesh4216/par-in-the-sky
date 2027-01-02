---
name: prove-a-bug
description: Looks for bugs in a part of the game and proves each one with a test that fails. Use it whenever somebody asks to look for bugs, to review code or to find out what can go wrong.
---

# Prove a bug

A suspicion is not a bug. It becomes one when a test fails because of it. And a test that only repeats what the code does can never fail.

1. Read `docs/spec.md` and the files you were asked about.
2. List every number and every sentence that these files show to a visitor or to the staff.
3. For each of them, find the right answer in a second way, one that does not use the code you are testing. Play the 239 recorded races again and count what really happened. Compare two places that show the same thing. Work it out by hand for three visitors.
4. Then think of a booth, not of code style: a visitor who does something odd, a slow computer, a second window that opens late, a day file from another course, a day with 300 players, a clock that jumps.
5. Write each suspicion down in one sentence: who does what, what should happen, what happens instead.
6. Write the smallest test that compares the code with your second way, and run only that file. It asks for what should happen, never for the mistake. So it is red as long as the bug is there, and green after a right repair. First of all it makes sure that it has seen what it looks for: a test that sees nothing is green, too. Take every name and every colour from the code, never from memory.
   - What works without a page goes into `tests/suspicions.test.ts`: `npx vitest run tests/suspicions.test.ts`.
   - What only a page can show goes into `e2e/suspicions.spec.ts`, with the helpers from `e2e/helpers.ts`: `npx playwright test e2e/suspicions.spec.ts --project=chromium --timeout=30000`. Every run builds the page first.
7. The test **passes**: the suspicion was wrong. Remove the test, note the suspicion under "not a bug" and say why in one sentence. Never bend a test until it fails, and never turn it around so that it asks for the mistake: a test that passes both ways says nothing.
8. The test **fails**: check once more that it asks for something that the spec says or that a visitor would expect. If yes, the bug is proven. Keep the test.
9. The test **does not start**, because of a wrong name, or it **runs out of time**, because it waits for something that is not on the page: that says nothing, neither way. Repair it, or note the suspicion under "not tested".
10. Stop after eight suspicions, or when three bugs are proven.

Do not repair anything, and do not change any file except these two test files and `docs/log.md`. Somebody else decides what gets repaired.

At the end report two lists, proven bugs and suspicions that were wrong, one sentence each. Every line needs a test that you really ran. Then name what you could not test. Add the same to `docs/log.md`. No proven bug is a good result, too. But eight green tests say nothing about the rest of the code, so do not judge it.
