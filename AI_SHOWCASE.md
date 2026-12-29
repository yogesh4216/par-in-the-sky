# We gave Junie 1,500 golfers

*A story about working with Junie, the coding agent from JetBrains, while we built [Par in the Sky](README.md), a one-minute golf race for event booths.*

**In short:** an agent can change a golf hole in seconds, but it cannot feel whether the hole is fair. So we gave Junie a tool that can tell: 1,500 robot golfers play a hole in three seconds. Then we wrote one line, "Hole 5 fails rule C. Fix it.", and Junie did the rest. It tested, looked at a picture, changed one thing, tested again, and took back what did not help. Before, 12.0% of the beginner robots got stuck on that hole. After three changes it was 1.1%.

## The hole that was not fair

Hole 5 is called Pinball: five bumpers, and grass in the clouds with no fence. It looked fine. The robots said something else. This picture shows where the balls of 1,000 beginners ended up, red for a fall and blue for a stop:

![Hole 5 before: a thick red line of falls along both edges of the narrow start](docs/pictures/hole-5-before.png)

Rule C of our course says: at most 5% of the beginners may still be on a hole after 20 seconds, because then the game moves them on, and nobody likes that. On hole 5 it was 12%.

## What Junie got

Three small things in [`.junie`](.junie):

1. **A tool.** [`tools/lab-server.ts`](tools/lab-server.ts) is a small local MCP server with three functions. `test_hole` lets 1,500 robots play one hole and returns the numbers. `show_hole` returns the picture above. `test_course` checks all five rules on the whole course.
2. **A skill.** [`fix-a-hole`](.junie/skills/fix-a-hole/SKILL.md) says how to work: change one thing, test, keep it only if it helped, stop after five changes. It also says what a good hole is, so that nobody "repairs" a pinball hole by taking out the bumpers.
3. **Rules.** [`AGENTS.md`](.junie/AGENTS.md), for example: never loosen a check to make it pass.

## What Junie did

The whole prompt was: `Hole 5 fails rule C. Fix it. Do not commit.` Nothing in it mentions the tool or the skill. Junie found both.

| Test | Change | Moved on after 20 s | Fell | Middle time | Junie's decision |
|---|---|---|---|---|---|
| 1 | none | 12.0% | 70% | 9.5 s | |
| 2 | the narrow start and the wide middle now meet | 9.0% | 71% | 10.1 s | keep |
| 3 | the wide middle is longer | 12.4% | 72% | 11.4 s | take back |
| 4 | the middle is wider, 250 in place of 205 | **1.1%** | 48% | 7.8 s | keep |

![Hole 5 after: a wide green, and only a thin red line along its edge](docs/pictures/hole-5-after.png)

Then it tested the whole course, saw that all five rules pass, recorded the robots again, because old recordings do not fit a new hole, and ran all checks. The interesting line in the table is the third one. A person with a deadline might have kept that change, because it looks like a good idea. The numbers said no.

Every test writes its numbers into a file, so this table does not come from an agent's memory. That was useful: Junie's own report was right, but it left out the change that it had taken back.

## Before that: checks first, then code

The other big job for Junie was the physics. It is the heart of the game: a race is stored as a list of swipes, and playing it again must end on the same 1/120 of a second in every browser. "Nearly the same" is worth nothing there.

- **Before the code existed, there were 78 checks**: 63 single shots and 3 whole races from our prototype, 10,000 random shots, and one test that fails if the physics uses a calculation that browsers may round differently.
- **Junie wrote the physics against them.** The first try failed: its sine was not exact enough, and a moving gate started in the wrong place. The checks said so, and Junie repaired both. The second try passed, 27 minutes after the start.
- **Then we did not trust it.** There was a second version, written separately from the same spec. We let both play 2,000 races with random hands, 44 million steps. All races ended on the same step. We kept Junie's version.

## Who did what

We used two agents, and we want to be clear about it. Junie made the project skeleton in WebStorm and, as Junie CLI, the physics and the repair of hole 5. A second AI agent made the rest and gave Junie CLI its two jobs. A person decided, and tried the game with friends. The [work log](docs/log.md) has every step.

Junie CLI ran on free models. They were often busy, and most of the 28 minutes for hole 5 were spent waiting for an answer. The tests themselves took three seconds each.

## What went wrong

- In its first job, Junie rewrote `.gitignore` and dropped a line. A private planning file went to the public repository. We removed it, and `AGENTS.md` got a new rule: never remove lines from `.gitignore`.
- With Junie's physics, the lab suddenly said that nobody was stuck on hole 5. Too good to be true: the lab had read the times from the wrong place. Now it stops when a number is impossible.
- The game passed every test in one browser engine and failed in two others. One of them complained 41,000 times in a single test. Since then, whole races run in three engines with every push.
- The wider hole 5 has a price: typical robots do not make a hole in one there any more. It was 7% before.

## What you can copy

1. **Turn "good" into a number, and give the agent the tool that measures it.** Three functions were enough. It works for a golf hole, and it would work for a loading time, a search result or the text on a button.
2. **Return a picture, too.** The number says that something is wrong. The picture says where.
3. **Write down what must not be lost**, or the agent will find the shortest way to a better number.
4. **Write the checks before the code**, and let somebody else write the code.
5. **Keep a log that the agent does not write itself.** Its report was right and still not complete.

You can try it: open the project in a JetBrains IDE with Junie, make a hole in `src/holes` worse, and say "Hole 5 fails rule C. Fix it."
