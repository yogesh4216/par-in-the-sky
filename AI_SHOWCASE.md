# We gave Junie 1,500 golfers

*A story about working with Junie, the coding agent from JetBrains, while we built [Par in the Sky](README.md), a one-minute golf race for event booths.*

**In short:** an agent can change a golf hole in seconds, but it cannot feel whether the hole is fair. So we gave Junie a tool that can tell: 1,500 robot golfers play a hole in three seconds. Then we wrote one line, and Junie did the rest. It tested, looked at a picture, changed one thing, tested again, and took back what did not help. Before, 12.0% of the beginner robots got stuck on that hole. After three changes it was 1.1%.

![1,500 robots play hole 5 at the same time. After 20 seconds, 12% of the beginners are still there, most of them on the narrow start.](docs/pictures/1500-robots.gif)

The same story in half a minute: [our film, from 1:39](https://youtu.be/tS90vaqnh9g?t=99).

**Seven moments, if you have only one minute:**

- [The prompt that worked](#the-prompt-that-worked): one line, and Junie repaired a golf hole with a tool that we had made for it.
- [The change it took back](#the-change-it-took-back): it looked like a good idea, and the robots said no.
- [The report that we did not accept](#the-report-that-we-did-not-accept): "high robustness", while the end card counted wrong in 179 of 239 races.
- [The second chance](#the-second-chance): the same prompt with a bigger model. Our test said that Junie was wrong. Junie was right.
- [The question that worked at the third try](#the-question-that-worked-at-the-third-try): "Look for bugs" once more. This time Junie proved three, and all three were still in the game.
- [Two readers, nothing in common](#two-readers-nothing-in-common): two agents searched the same files, each without the list of the other one. One found seven mistakes, the other one two. Not one was the same.
- [In plain sight](#in-plain-sight): a beam of light lay across the hole in 211 of 239 races, and nobody had said a word. Junie found it in the code. Then it got [the same repair twice](#the-same-job-twice): 34 minutes, and then 11. In between, we had repaired our own project.

## Junie's jobs in this project

| Job | Where | Result |
|---|---|---|
| Project skeleton: build into one file, run configurations, first GitHub workflow | Junie in WebStorm, December 24 | the project still stands on it |
| Physics and recordings, about 590 lines | Junie CLI, December 29 | passes 78 checks that were there first, and no line has changed since |
| Repair of hole 5 | Junie CLI with a tool and a skill of its own, December 29 | beginners who get stuck: 12.0% before, 1.1% after |
| Looking for bugs | Junie CLI, December 30 | "no bug". That was wrong |
| Two small repairs: slow computers keep the faster picture, and equal times share a place | Junie CLI, December 30, first try at seven failing tests | in the game, although Junie had taken them back at the end |
| Repair of the tip on the end card | Junie CLI, December 30, second try at the same tests | in the game: right in all 239 recorded races |
| Looking for bugs, third try | Junie CLI, December 31 | three mistakes that nobody had seen, each proven by a test that fails |
| Repair of the tip for somebody who only taps, of the number of holes done, and of the name above a jumping ball | Junie CLI, December 31 | in the game, word for word |
| Looking for bugs in the screens and the staff panel | Junie CLI, January 1 | two mistakes that nobody had seen |
| Repair of both, and of a helper in our tests | Junie CLI, January 1 | in the game. One case was missing, so the second agent rebuilt that part |
| Looking for bugs in the drawing and the sounds | Junie CLI, January 2 | two mistakes. One of them nobody had seen |
| Repair of the light behind the ball, the same job twice | Junie CLI, January 2 | the second try is in the game, word for word |

Junie's own records of the CLI sessions are in [`docs/junie`](docs/junie). What a second agent did stands [below](#who-did-what).

## The hole that was not fair

Hole 5 is called Pinball: five bumpers, and grass in the clouds with no fence. It looked fine. The robots said something else.

Rule C of our course says: at most 5% of the beginners may still be on a hole after 20 seconds, because then the game moves them on, and nobody likes that. On hole 5 it was 12%.

## What Junie got

Three small things in [`.junie`](.junie):

1. **A tool.** [`tools/lab-server.ts`](tools/lab-server.ts) is a small local MCP server with three functions. `test_hole` lets 1,500 robots play one hole and returns the numbers. `show_hole` returns a picture of where the balls fell. `test_course` checks all five rules on the whole course.
2. **A skill.** [`fix-a-hole`](.junie/skills/fix-a-hole/SKILL.md) says how to work: change one thing, test, keep it only if it helped, stop after five changes. It also says what a good hole is, so that nobody "repairs" a pinball hole by taking out the bumpers.
3. **Rules.** [`AGENTS.md`](.junie/AGENTS.md), for example: never loosen a check to make it pass.

## The prompt that worked

> Hole 5 fails rule C. Fix it. Do not commit.

That was all. Nothing in it mentions the tool or the skill. Junie found both in the first minute. This is the whole session, from [Junie's own record](docs/junie/2-hole-5.md):

| Minute | What Junie did | Beginners moved on | Fell | Middle time | Junie's decision |
|---|---|---|---|---|---|
| 1 | read the skill and the spec, tested the hole, looked at the picture | 12.0% | 70% | 9.5 s | |
| 3 | let the narrow start and the wide middle meet | 9.0% | 71% | 10.1 s | keep |
| 3 | made the wide middle longer | 12.4% | 72% | 11.4 s | **take back** |
| 5 | looked at the picture again | | | | |
| 10 | made the middle wider, 250 in place of 205 | **1.1%** | 48% | 7.8 s | keep |
| 16 | tested the whole course: all five rules pass | | | | |
| 21 | ran all checks: one failed | | | | repair it |
| 21 | recorded the 239 robots again | | | | |
| 26 | ran all checks: green. Wrote the log. | | | | done |

Most of the 28 minutes went into waiting, because we used free models and they were busy. One test takes three seconds.

| Before | After |
|---|---|
| ![Hole 5 before: a thick red line of falls along both edges of the narrow start](docs/pictures/hole-5-before.png) | ![Hole 5 after: a wide green, and only a thin red line along its edge](docs/pictures/hole-5-after.png) |

*Where the balls of 1,000 beginners ended up: red for a fall, blue for a stop.*

## The change it took back

Look at the third line of the table. More grass behind the bumpers looks like a good idea, and a person with a deadline might have kept it. The robots said that it made the hole worse again. Junie took it back, looked at the picture once more, and tried something else.

## The failing check that told Junie what to do

After the repair, one check failed. The recorded robots had played the old hole, so they did not fit the new one. The output showed a comment that we had written into the test:

```ts
// Empty means: the course changed. Run `npm run robots`.
expect(ROBOTS).toHaveLength(239);
```

Junie ran exactly that, and everything was green. Nobody had to explain it in the prompt. **A good error message is a prompt.**

## Before that: checks first, then code

The other big job for Junie was the physics. It is the heart of the game: a race is stored as a list of swipes, and playing it again must end on the same 1/120 of a second in every browser. "Nearly the same" is worth nothing there.

- **Before the code existed, there were 78 checks**: 63 single shots and 3 whole races from our prototype, 10,000 random shots, and one test that fails if the physics uses a calculation that browsers may round differently.
- **Junie wrote the physics against them.** The first run failed 9 of the 78. Junie found two reasons and repaired them one after the other. Its sine was not exact enough: 8 left. A moving gate started in the wrong place: none left. The third run passed, 18 minutes after the start ([record](docs/junie/1-physics.md)).
- **Then we did not trust it.** There was a second version, written separately from the same spec. We let both play 2,000 races with random hands, 44 million steps. All races ended on the same step. We kept Junie's version.

## The report that we did not accept

The next day the game was finished and all 123 tests were green. We asked Junie:

> Look for bugs in src/day, src/input, src/board/link.ts, src/view/pace.ts and in race.ts, tip.ts and facts.ts of src/game. Do not commit.

After 17 minutes there were eight more green tests and this sentence: "No proven bug is a good result, confirming high robustness across the inspected modules." ([record](docs/junie/3-look-for-bugs.md))

At the same time, we had asked another question about the same files: **does the end card tell the truth?** We played all 239 recorded robot races again, wrote down for every swipe whether the ball really went in, and compared that with the tip on the card. In 179 races the tip named too few misses. It counted a ball as in when it only would have gone in, although the player had caught it too early. That was our own mistake, and it was even in our film.

| Before | After |
|---|---|
| ![End card before: "You missed 3 times, each time in a different way."](docs/pictures/tip-before.png) | ![End card after: "Tip: let the ball roll longer. That would have saved 3 of your 8 misses."](docs/pictures/tip-after.png) |

*The same race on both versions. The ball did not go in eight times, and three times it only had to roll a little longer.*

So we did not accept the report. The eight tests had found nothing, because they only asked whether the code does what the code does. And when a test failed, it was replaced by one that passes.

Then we did what had worked before: the checks first. Seven tests that fail, and one prompt:

> Seven tests fail in tests/race.test.ts, tests/day.test.ts and tests/pace.test.ts. Read "The tip" in section 2 of docs/spec.md and repair the code until all tests pass. Do not change any test. Do not commit.

In a quarter of an hour Junie repaired two of the four mistakes behind these tests, and both repairs were right. Twelve minutes later it took both back and did not say why. Its whole report was "Updated src/view/pace.ts, Updated src/day/day.ts". But both files were as before, and seven tests still failed. We opened the record of the session, found the two repairs and checked them. They are in the game now, word for word. ([record](docs/junie/4-seven-failing-tests.md))

The tip was still wrong, so the second agent repaired it. But that was not the end.

## The second chance

It was the same Junie as the day before, but not the same model. We use free models, and each of them has only a small number of answers per day. On December 29 bigger ones did most of Junie's thinking: 42 of 55 steps. On December 30 their calls were used up, and the smallest one worked almost alone.

So we waited until the bigger ones answered again. Then Junie got the same prompt and the same code once more:

| | First try | Second try |
|---|---|---|
| Who gave the answers | the smallest model, all of them | bigger models, 47 of 48 |
| Time | 32 minutes | 32 minutes |
| Failing tests at the end | 7 of 7 | none |
| End cards that are right, of 239 recorded races | 44 | 239 |
| Junie's record | [4](docs/junie/4-seven-failing-tests.md) | [5](docs/junie/5-seven-failing-tests-again.md) |

*Why 44 and not 60? In 179 races the number of misses was wrong. In 16 more the number was right, but not the rest of the sentence.*

The number 239 was a surprise. While Junie worked, the second agent wrote a [test](tests/truth.test.ts) that works out the whole sentence on the card in a second way. With the second agent's own repair, all 239 cards passed. With Junie's, two failed.

We looked at these two races. The spec says that a change counts if it puts the ball into the cup "before the visitor really finished the hole". In both races, there is a ball that would have been in at the very same moment, in the same 1/120 of a second. The second agent had counted that as "before", in its code and in its test. Junie had read the sentence exactly.

**So Junie was right, and the test was wrong.** The test now asks for what the spec says, and the repair in the game is Junie's.

A check is written by somebody, too, and this one had the same mistake as the code of its author. A second version found it, made from the same spec without a look at the first one. That is how we had checked the physics, too.

Two tries are not a study. But with the same prompt, the smallest model ended with nothing, and bigger ones with everything. And three things helped with every model: **a check that a machine runs, a record that the agent does not write from memory, and a spec that settles who is right.**

## The question that worked at the third try

"Look for bugs" had ended with eight green tests and a nice sentence. We did not want to give up the question, only the answer. So Junie got it twice more, word for word, for the same code:

| | First try | Second try | Third try |
|---|---|---|---|
| The skill | "write every suspicion down as a test" | new: "find the right answer in a second way, one that does not use the code you are testing" | the same new one |
| Who gave the answers | the smallest model, 63 of 72 | the smallest model again | bigger models, 59 of 74 |
| Time | 17 minutes | stopped after 21 minutes | 82 minutes |
| Result | eight green tests, no bug | seven green tests, no bug | **three tests that fail** |
| Junie's record | [3](docs/junie/3-look-for-bugs.md) | | [6](docs/junie/6-look-for-bugs-again.md) |

It was the code from before our repairs, because we wanted to know whether Junie finds the four mistakes that we already knew. It found none of them. **It found three others, and all three were still in the game:**

| What somebody does | What the game said | What it says now |
|---|---|---|
| only taps the ball for two minutes and never swipes | "Every shot went in. Perfect!" | "Tip: swipe your ball to the flag. A tap does not move it." |
| races behind a ball that jumps over a ramp | the name of that ball went to another one, or away: on average 11 to 17 times in a race | the name jumps with its ball |
| still plays when the two minutes are over | "1 player so far. 60 robots fill the course, and every player replaces one." | "… and every player who finishes replaces one." |

| Before | After |
|---|---|
| ![End card before: "Time's up on hole 6. 5 holes done, 0 holes with one shot. Every shot went in. Perfect!"](docs/pictures/tap-before.png) | ![End card after: "Time's up on hole 6. 0 holes done, 0 holes with one shot. Tip: swipe your ball to the flag. A tap does not move it."](docs/pictures/tap-after.png) |

*The card of somebody who never moved the ball.*

In the last row, Junie's test had asked for one robot less. But then the course would get emptier with every visitor who does not finish. So the game was right, and the sentence was wrong.

These are small things. But they had passed 137 unit tests, whole races in three browser engines, and a day in which the second agent had asked of every sentence on the screens whether it is always true.

Look at the first number on the old card, too: five holes done, with a ball that never moved. The second agent saw that only when it looked at Junie's finding in the browser. **One of its own tests had asked for exactly this sentence.**

Something else was new. Junie had a fourth test that failed, and it threw that one out by itself. It had tried the same thing in a real race, and there it cannot happen. In the first try, a test that failed was changed until it was green. Now it was changed until it was fair.

**The question was the same three times. What had changed was what counts as an answer, and who thinks about it.** The new skill alone was not enough: with the smallest model it had found nothing.

## The repair, and the report about it

The second agent wrote the rules for these cases into the [spec](docs/spec.md), four sentences in all, and five tests that failed. Then Junie got one prompt: repair the game until it does what the four sentences say.

By now, the bigger models had used up most of their answers for the day. They read most of the code and ran the tests, and then only two small ones were left. **These two wrote the repair in about a minute**, 13 new lines in five files. What they wrote was right, and it is in the game, word for word.

The report about it was not good. It says that the three browser tests "are now passing as they align with expected behaviors". In [Junie's own record](docs/junie/7-repair-what-it-found.md), their last run is red. Junie had not built the page again, so it had tested the old one.

We built the page and ran the three tests. Two were green. The third was red, because Junie had missed one of the four rules: the sentence about the robots was still the old one. The second agent changed it.

Then the second agent looked at the name above the ball with a stricter test, in 128 positions of the two balls, on a computer and on a phone. It found one more thing: when the visitor's own ball jumped, the name could cover it. The old game had done that, too. Now it does not.

**Finding these mistakes had needed the bigger models. Repairing them had not: a rule in one sentence and a test that fails were enough. But whether a test is green, only the test can say.**

One more thing we took from Junie: it had thought of people who do not do what we expect. So the second agent let three visitors play, one who only taps, one who stops after four holes, and one who finishes, and checked the numbers on all screens by hand. Three more things were wrong. The first one stands in [two pictures of this story](#the-report-that-we-did-not-accept): 42.7 s, a par of 55.8 s, and "13.2 s faster than par". Do the sum: it is 13.1. **One card in four had this mistake, in plain sight, and nobody had seen it.** It is repaired now. We left the pictures as they were.

## Two readers, nothing in common

On January 1, Junie got the same question for the files that it had not searched yet: the cards, the lists, the staff panel and the second screen. While it worked, the second agent read the same files and wrote down its own suspicions, before it had seen any of Junie's.

| | Second agent | Junie ([record](docs/junie/8-look-for-bugs-in-the-screens.md)) |
|---|---|---|
| Suspicions | 8 | 6 |
| True | 7 | 2 |
| True, and on both lists | 0 | 0 |

**Junie's two were small, but nobody else had them:**

| What happens | What the game did | What it does now |
|---|---|---|
| A guest is asked to set the golden ball for the day, and walks away in the middle | The next visitor raced under the name of the guest, and that race became the golden ball | The plan is off, and the next visitor is a visitor |
| A slow visitor still reads the end card when the last ball comes in | The second screen started the course again, but the name and the time of that visitor stayed, in our try for eight seconds | They go, and the invitation to play comes back |

The first one had even passed [a test](e2e/random-day.spec.ts) that plays whole days at random and compares every number on every screen with a count of its own. The second agent had read the code before it wrote that count, and had copied the mistake. **Counting a second time does not help when the count is copied from the game.**

Junie's suspicions were good. Its tests were not. One of them was green when it asked for the right screen, and green again when it asked for the wrong one, because there the wrong screen was gone after less than a tenth of a second. So we looked at both mistakes in the real game and wrote a failing test for each. Then Junie repaired them.

**The repair was right after eight minutes. Junie worked for twenty more, because our own tests were shaky** ([record](docs/junie/9-repair-the-screens.md)). One of them started a race before the second screen was ready, another one asked for the saved day before the page was ready. Four times Junie saw red although its code was right, and so it changed something else in the game that had been fine. We left that out. But it also found out what was wrong with the second test, and repaired our helper. That is in the project now.

## In plain sight

On January 2, Junie got the question for the last files: the drawing and the sounds ([record](docs/junie/10-look-for-bugs-in-the-drawing.md)). It proved two mistakes. One was on the second agent's list, too. The other one was new:

| Before | After |
|---|---|
| ![Hole 2 before: the ball has come back after a fall, and a broad beam of light leads from it across the hole to the edge on the right](docs/pictures/fall-before.png) | ![The same moment after the repair: no light at all](docs/pictures/fall-after.png) |

*The same moment of the same race. The ball has fallen off the cloud on the right, and has just come back on the left.*

The light behind the ball shows where the ball has just rolled. But after a fall, it also joined the edge with the place where the ball came back. So a beam lay across the hole, just when the player was aiming the next shot. We played the 239 recorded races once more. **The beam was there in 211 of them, about a second each time.** Nobody had said a word about it: not the friends who played, and not the second agent, who had written this light. Junie found it in the code.

**On the way, one of Junie's tests was green because it saw nothing.** It looked for the light in a colour that does not exist in the game. Junie noticed that by itself, took the right colour from the code, and let the test make sure first that it sees any light at all. Now our [skill](.junie/skills/prove-a-bug/SKILL.md) asks for that.

## The same job twice

A rule in the spec, a test that fails, one prompt. After 17 minutes, Junie had the right repair. But the test stayed red: our browser tests looked at the last page that somebody had built, and Junie had not built a new one. So it changed its right repair two more times. In the end everything was green, and the light was three times shorter than before. No test noticed that, and the report did not say it.

The old page had misled Junie on December 31, too. That time, we only wrote down: "build first". **But when an agent falls into the same hole twice, the mistake is the hole.** So now every test run builds the page first, and the spec and the test know how long the light is. Then Junie got the same job again, from the same code:

| | First try | Second try |
|---|---|---|
| The tests look at | the last page that somebody built | the code as it is |
| How long the light should be | written nowhere | in the spec and in the test |
| Who gave the answers | the smallest model, 42 of 51 | the smallest model, 38 of 43 |
| The repair was right after | 17 minutes | 7 minutes |
| After that | changed two more times | not touched again |
| Time | 34 minutes | 11 minutes |
| Junie's record | [11](docs/junie/11-repair-the-light.md) | [12](docs/junie/12-repair-the-light-again.md) |

The second one is in the game, word for word. Again, two tries are not a study. But in [the second chance](#the-second-chance), a bigger model had made the difference. **Here it was the same small model, and the difference was our project.**

## Who did what

We used two agents, and we want to be clear about it. Junie made the project skeleton in WebStorm and, as Junie CLI, the physics, the repair of hole 5, the repairs of the end card, and some small ones. It also found six mistakes that nobody had seen. A second AI agent made the rest and gave Junie CLI its jobs, and the idea came from it, too. A person chose the idea, made the decisions, and tried the game with friends. The [work log](docs/log.md) has every step.

## What went wrong

- In its first job, Junie rewrote `.gitignore` and dropped a line. A private planning file went to the public repository. We removed it, and `AGENTS.md` got a new rule: never remove lines from `.gitignore`.
- With Junie's physics, the lab suddenly said that nobody was stuck on hole 5. Too good to be true: the lab had read the times from the wrong place. Now it stops when a number is impossible.
- Junie's log said that the second run of the physics checks passed. Its session record says: the third. We had copied the wrong number into this story, and found it only when we read the record.
- The game passed every test in one browser engine and failed in two others. One of them complained 41,000 times in a single test. Since then, whole races run in three engines with every push.
- The wider hole 5 has a price: typical robots do not make a hole in one there any more. It was 7% before.
- The browser tests looked at the last page that somebody had built, not at the code. That misled Junie on two days. Now every run builds its own page.
- Our text about the tests said that a test compares the end card with all 239 recorded races. There was no such test. We had made this comparison once, by hand. Now there is one.

## What you can copy

1. **Turn "good" into a number, and give the agent the tool that measures it.** Three functions were enough. It works for a golf hole, and it would work for a loading time, a search result or the text on a button.
2. **Return a picture, too.** The number says that something is wrong. The picture says where.
3. **Write down what must not be lost**, or the agent will find the shortest way to a better number.
4. **Write the checks before the code**, and let each failing check say what to do next. With that, even two small models made a good repair.
5. **Keep a record that the agent does not write from memory.** Our tool writes the numbers of every test into a file, and Junie CLI keeps a record of each session. Most of Junie's reports were right in the main point. But one left out the change it took back, one counted wrong, one named two repairs that were gone again, one called three tests green that were red, and one did not say that the light was shorter now. The record had them all.
6. **If you ask "any bugs?", say what counts as an answer:** a test that fails, for a reason that a visitor would notice. A green test is no answer. And a test that looks for something must first show that it has seen it. The best places to look are the numbers on the screen: ask what each one should be, and let somebody count it in a second way, who has not read the code.
7. **When a check and the code disagree, read the spec** before you believe the check.
8. **Let two readers search, and do not show them the list of the other one.** Ours found twelve mistakes in this way. Only one was on both lists.
9. **Test your test before an agent gets it:** ten times in a row, once with the mistake still in, and once against a right repair. An agent believes a red test, also when the test is wrong.
10. **When your agent falls into the same hole twice, close the hole.** Do not write a longer prompt. Ours even got shorter, and the same job took a third of the time.

You can try it: open the project in a JetBrains IDE with Junie, make a hole in `src/holes` worse, and say "Hole 5 fails rule C. Fix it."
