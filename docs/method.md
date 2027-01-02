# How we built it, and how we know that it works

Short version: we built the idea as a throwaway prototype, let two friends play it, wrote down what the finished game has to do, and wrote the checks before the code. Robot golfers test every hole. They are a tool for building, not a proof that people like the game.

## The problem

An event booth has little time and a lot of noise. A visitor stays for a minute or two, nobody reads instructions, a crowd stands behind the player, the Wi-Fi is bad or gone, and the staff has other things to do. Most small games fail there for simple reasons: they need an explanation, a login or a network, or they show an empty list of best times in the morning.

So these were our rules: about one minute, one movement to learn, nothing to type, something to watch for the crowd, no network, and a course that is never empty. The [README](../README.md#what-a-booth-needs-and-what-the-game-does) shows, line by line, what the game does about each problem.

## Steps

1. **Idea and prototype (December 24).** An AI agent proposed the idea, and the author chose it after two others had been dropped. Then came a rough version of the golf race, in one file. Two friends of the author played it.
2. **Spec and checks.** The prototype was thrown away. What stayed are a [spec](spec.md), [tasks with checks](tasks.md), and 63 recorded shots and 3 recorded races that the new physics has to repeat.
3. **Physics (December 29).** Written by Junie against those checks.
4. **Robot golfers and the lab.** They play the course before people do, and they check five rules.
5. **The game around it**, with whole races in real browsers as tests.
6. **Repair of the weakest hole**, by Junie, with the lab as its tool.
7. **Course frozen**, because recorded balls only fit the course they were played on.

## What people told us

Two people, on December 24, with the prototype:

| | Friend 1 | Friend 2 |
|---|---|---|
| Understood it at the start | no | only after playing several times |
| Played to the end | yes | yes |
| Races played | 3 | 3 |
| Would play again | yes | yes |

Two friends are not a study. But both said the same thing about the start, so we changed it: the goal now comes first, the visitor's own ball is shown next to the word "You", a light finger shows the movement, and the start button is itself the first swipe. **Nobody outside this project has tried the new start yet.**

## What robots told us

The numbers below come from `npm run lab`, with the finished course and seed 1. The same seed gives the same table on every computer.

| Robots | Races | Middle time | 95% are faster than |
|---|---|---|---|
| pro | 200 | 32.8 s | 38.3 s |
| typical | 800 | 47.9 s | 60.2 s |
| beginner | 1,000 | 70.5 s | 90.1 s |

| Rule for the course | Limit | Result |
|---|---|---|
| A. Middle time of typical robots | 45 to 75 s | 47.9 s |
| B. 95% of typical robots | under 90 s | 60.2 s |
| C. Beginners who are still on a hole after 20 seconds and get moved on | at most 5% on any hole | 4.8% on hole 7, less on all others |
| D. Share of a race that one hole takes | 5 to 25% | 8 to 15% |
| E. How often hands with about a third less error win | at least 70% | 72.6% |

Rule E is the fairness rule: whoever shoots better should usually win, but not always, or nobody would play against a friend who is good at it.

**What these numbers do not say.** A robot golfer sees the course, thinks for a moment and shoots with an unsteady hand. How unsteady, we decided: it is an assumption, not a measurement of people. Robots do not get confused, do not talk to friends and do not feel fun. So the lab can find a hole that is unfair or too slow. It cannot tell whether the game is good. For that, the game stores every race of a day, and `npm run report -- the-file.day.json` shows on which holes real visitors had trouble. It counts people only, never robots.

## How we know that a race repeats exactly

- The physics uses only + − × ÷, square roots and rounding. Browsers may calculate sine and cosine differently in the last digits, so it has its own. A test fails if any other function appears in it.
- 63 shots and 3 whole races from the prototype have to come out the same.
- We compared Junie's physics with a second version, written separately from the same spec: 2,000 races and 44 million steps. All races ended on the same step.
- Whenever a visitor finishes, the game plays the recording back at once and compares the last step.
- `?selftest` does it again in your own browser, with 242 races. It passes in the engines of Chrome, Firefox and Safari.

## How we know that the end card tells the truth

[A test](../tests/truth.test.ts) plays all 239 recorded races again and works out the sentence on the card in a second way, without the code behind the card. Both have to be the same, word for word. We made this comparison late, on December 30, and it found a mistake that 123 green tests had not seen: in 179 of the 239 races the tip named too few misses. It is repaired now, and all 239 sentences are right. [The story](../AI_SHOWCASE.md#the-report-that-we-did-not-accept) has the two cards side by side. At first this test had a small mistake of its own, and Junie's repair [brought it to light](../AI_SHOWCASE.md#the-second-chance).

The 239 races have a gap, too: they come from robots, and every robot plays properly. None of them only taps the ball for two minutes. Junie thought of that on December 31. The card of such a visitor said "Every shot went in. Perfect!", and it counted holes as done where the ball never went in. Both are [repaired](../AI_SHOWCASE.md#the-question-that-worked-at-the-third-try), and a browser test now taps for two minutes. After that, we checked the numbers on all screens by hand, with three visitors who behave differently. On one card in four, the time, par and the difference between them did not add up, because the game had rounded each of them alone. Now they always do, and a test tries 14,400 pairs of times.

Since January 1 a test does this check by hand itself. In [a day without a plan](../e2e/random-day.spec.ts), visitors and staff do 25 things in any order, also the unusual ones: the power goes, the golden ball is removed, yesterday comes back. After each of them, the test compares every number on every screen with a count of its own. On its first day it found a mistake that nobody had thought of: after a power cut, the second screen had forgotten who played last. That is repaired.

This test had a gap as well. Its count said that a planned golden ball stays when the guest walks away, because the game did it like that, and the count came from somebody who had read the code. So it was green, and the next visitor got the golden ball of the guest. Junie [found it](../AI_SHOWCASE.md#two-readers-nothing-in-common) on the same day. Now the count follows the spec, not the game.

## How we know that the light follows the ball

A picture is harder to check than a number. After a fall, a beam of light lay across the hole for about a second, in 211 of the 239 recorded races, and nobody had said a word about it. Junie [found it](../AI_SHOWCASE.md#in-plain-sight) on January 2. Now a robot that falls nine times plays a whole race in a test, on a computer and on a phone. The test takes every line of the light, 60 times per second, and compares it with the way of the ball in the last 0.4 seconds, also when the window gets another size.

## Tests

With every push, GitHub runs types, 142 unit tests, the lab with its five rules, and whole races in three browser engines, with a mouse, a finger or only the keyboard. Some of them do what happens at a booth: the network goes away, somebody walks off in the middle of a race, the browser gets killed, a window is closed and opened again. In a long run, 200 races in a row used no more memory at the end than at the start. And once, robot visitors came for a whole hour at normal speed, in each of the three engines: 122 finished a race, 24 walked away in the middle, and nothing went wrong.

## What we did not test

- A real event, with real visitors and noise.
- A real iPhone or a real Safari. We used the engine behind Safari, on a Mac.
- A big touch screen. A test plays a whole race with a finger at phone size, but nobody has stood in front of a large one.
