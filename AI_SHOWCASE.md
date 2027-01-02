# We gave Junie 1,500 golfers

*A short case study about working with Junie, the coding agent from JetBrains. We used it to build [Par in the Sky](README.md), a one-minute golf race for event booths.*

**In short:** an agent can change a golf hole in seconds, but it cannot feel whether the hole is fair. So we gave Junie a tool that can tell: 1,500 robot golfers play a hole in three seconds. Then one line was enough. Before, 12.0% of the beginner robots got stuck on that hole. After three changes it was 1.1%. Later, Junie searched the finished game and found six mistakes that nobody had seen. And one repair took the same small model 34 minutes, and then only 11, because in between we had repaired our own project.

![1,500 robots play hole 5 at the same time. After 20 seconds, 12% of the beginners are still there, most of them on the narrow start.](docs/pictures/1500-robots.gif)

In half a minute: [our film, from 1:39](https://youtu.be/tS90vaqnh9g?t=99). With every table and every mistake: [the long story](docs/ai-story.md).

## The prompt that worked

> Hole 5 fails rule C. Fix it. Do not commit.

Rule C says: at most 5% of the beginners may still be on a hole after 20 seconds. On hole 5 it was 12%. The prompt names no tool and no file, because everything was ready in [`.junie`](.junie):

- **A tool.** [A small MCP server](tools/lab-server.ts) of our own. `test_hole` lets 1,500 robots play a hole and returns the numbers. `show_hole` returns a picture of where the balls fell.
- **A skill.** [`fix-a-hole`](.junie/skills/fix-a-hole/SKILL.md): change one thing, test, and keep it only if it helped.
- **Rules.** [`AGENTS.md`](.junie/AGENTS.md), for example: never loosen a check to make it pass.

Junie found the tool and the skill in the first minute and did the rest alone ([its own record](docs/junie/2-hole-5.md)):

| What Junie did | Beginners who got stuck | Its decision |
|---|---|---|
| tested the hole and looked at the picture | 12.0% | |
| let the narrow start and the wide middle meet | 9.0% | keep |
| made the wide middle longer | 12.4% | **take back** |
| made the middle wider | **1.1%** | keep |

More grass behind the bumpers looks like a good idea, and a person with a deadline might have kept it. The robots said no, and Junie took it back.

| Before | After |
|---|---|
| ![Hole 5 before: a thick red line of falls along both edges of the narrow start](docs/pictures/hole-5-before.png) | ![Hole 5 after: a wide green, and only a thin red line along its edge](docs/pictures/hole-5-after.png) |

*Where the balls of 1,000 beginners ended up: red for a fall, blue for a stop.*

Then one check failed, because the recorded robots did not fit the new hole any more. A comment in that test says "the course changed. Run `npm run robots`." Junie did exactly that, and everything was green. **A good error message is a prompt, too.**

## The report that we rejected

The next day the game was finished, and all 123 tests were green. We asked Junie to look for bugs. It wrote eight more green tests and this sentence: "No proven bug is a good result, confirming high robustness across the inspected modules."

At the same time, we had asked another question: **does the end card tell the truth?** We played all 239 recorded races again. In 179 of them, the tip on the card named too few misses. One card said "You missed 3 times", and it was 8 times.

So we rejected the report. Its tests had only asked whether the code does what the code does. Now a [skill](.junie/skills/prove-a-bug/SKILL.md) says what counts as an answer: a test that fails, and that finds the right result in a second way, without the code it is testing.

For the wrong tip, Junie got seven failing tests and one prompt. With the smallest free model, all seven still failed at the end. Five hours later, with bigger models, they were green after 32 minutes. But then a new test of ours said that Junie's tip was wrong in two of the 239 races. We read the rule again. **Junie had followed it exactly, and our test had not.** Junie's repair is in the game.

## The bugs that an agent caught

With the better skill and bigger models, Junie got the question "Look for bugs" on three more days, for one part of the game after the other. It found six mistakes that nobody had seen. This one was in plain sight:

| Before | After |
|---|---|
| ![Hole 2 before: the ball has come back after a fall, and a broad beam of light leads from it across the hole to the edge on the right](docs/pictures/fall-before.png) | ![The same moment after the repair: no light at all](docs/pictures/fall-after.png) |

*The same moment of the same race. The ball has fallen off the cloud on the right, and has just come back on the left.*

After a fall, a beam of light lay across the hole for about a second, just when the player was aiming the next shot. **It was there in 211 of our 239 recorded races.** Nobody had said a word about it: not the friends who played, and not the second agent, who had written this light. Junie found it in the code.

Two more of the six: somebody who only tapped the ball for two minutes read "Every shot went in. Perfect!" And when a guest who was asked to set the golden ball of the day walked away, the next visitor raced under that guest's name.

## The change that we rejected, and the same job twice

Junie got the repair of the light, too. After 34 minutes, all tests were green. **We rejected it, because the light was now three times shorter than before.** No test had noticed that, and the report did not say it.

[Junie's own record](docs/junie/11-repair-the-light.md) showed what had happened. After 17 minutes, its repair was right. But our browser tests looked at the last page that somebody had built, not at the code. So they stayed red, and Junie changed its right repair two more times. Two days before, it had fallen into the same trap.

We did not write a longer prompt. We repaired our project: every test run builds the page first now, and the spec and the test say how long the light is. Then Junie got the same job again, from the same code:

| | First try | Second try |
|---|---|---|
| Who gave the answers | the smallest model, 42 of 51 | the smallest model, 38 of 43 |
| Time | 34 minutes | 11 minutes |
| Versions | three | one |
| Result | rejected | in the game, word for word |
| Junie's record | [11](docs/junie/11-repair-the-light.md) | [12](docs/junie/12-repair-the-light-again.md) |

Two tries are not a study. But it was the same job for the same small model. **The difference was our project.**

## Who did what

We used two agents, and we want to be clear about it.

| Who | What |
|---|---|
| Junie in WebStorm | The project skeleton, the build into one file, and the first GitHub workflow |
| Junie CLI | The physics, the heart of the game, written against 78 checks that were there first. The repairs of hole 5, of the tip on the end card and of the light, and some small ones. It also found the six mistakes |
| A second AI agent | The idea, the spec and the checks, the robots, most of the game, the film and the texts. It also gave Junie CLI its jobs |
| A person | Chose the idea, made the decisions, and tried the game with friends |

## What you can copy

1. **Turn "good" into a number, and give the agent the tool that measures it.** It works for a golf hole, and it would work for a loading time or a search result.
2. **Return a picture, too.** The number says that something is wrong. The picture says where.
3. **Say what counts as an answer.** For "any bugs?" that is a test that fails, not a nice sentence.
4. **Write the checks before the code**, and let a failing check say what to do next.
5. **Keep a record that the agent does not write from memory.** Most of Junie's reports were right in the main point. What they left out stood in the record.
6. **Test your test before an agent gets it:** ten times in a row, once with the mistake still in, and once against a right repair. An agent believes a red test, also when the test is wrong.
7. **When your agent falls into the same hole twice, close the hole.** Do not write a longer prompt.

**Try it:** open the project in a JetBrains IDE with Junie, make a hole in `src/holes` worse, and say "Hole 5 fails rule C. Fix it."

**Read more:** [the long story](docs/ai-story.md), [Junie's own records of its twelve sessions](docs/junie), and [the work log](docs/log.md) with every step.
