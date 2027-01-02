# Par in the Sky

**A one-minute golf race for event booths.** Swipe your ball over nine small greens in the clouds, against the recorded balls of everybody who played before you today.

**[Play it now](https://yogesh4216.github.io/par-in-the-sky/)** on a computer or a phone. Nothing to install.

**[Watch the film](https://youtu.be/tS90vaqnh9g)**, 2 minutes 21 seconds.

![Six seconds of a race: the player's white ball jumps from one cloud to the next and drops, and hole 4 slides in. Robots race along, and a map beside the game shows all balls live.](docs/pictures/race.gif)

Made for the Cloud9 × JetBrains hackathon "Sky's the Limit", category 3, Event Mini Game.

## Try it in two minutes

1. **Play.** Swipe the ball to the flag. That starts the race, and it is the whole lesson: every shot works like this.
2. **Open the second screen.** Press "Second screen" beside the game (you need a wide window), switch your network off and race once more. Both windows go on, because they talk to each other directly.
3. **Race yourself.** In that second race your first ball is on the course, too. It is the only plain one: robots have a dark visor with two bright eyes.
4. **See how a day begins.** Add [`?booth`](https://yogesh4216.github.io/par-in-the-sky/?booth) to the address. The course starts with 60 grey robots, and every visitor who finishes replaces one.
5. **Check the promise.** Open [`?selftest`](https://yogesh4216.github.io/par-in-the-sky/?selftest). Your browser plays recorded races again and says whether each of them ends in the same 1/120 of a second.

No mouse? Enter starts, the arrow keys aim, and the space bar builds up power.

The web page shows a **sample day: 239 robots stand in for visitors**, so that you see a full course. The game says so on every screen.

## What a booth needs, and what the game does

| A booth needs | Par in the Sky |
|---|---|
| Short visits | Nine holes take a typical robot golfer 48 seconds and a beginner robot 71 (middle times). After two minutes a race stops in any case. |
| No explanation | The start button is already the first swipe. Nobody types anything. |
| A fresh game for the next visitor | It goes back to the title by itself: after 25 seconds without a hand in a race, after 30 seconds on the end card. |
| Something for the crowd | The second screen shows all nine holes with every ball, live, and the ten best times. No text is smaller than 28 pixels on a Full HD monitor, lying or upright. |
| No Wi-Fi | The whole game is one file of 0.4 MB. It asks the network for nothing, and the second screen works from the same file. |
| A long day | Every race is on the disk when it ends. We kill the browser in a test, and the day is still there. |
| Privacy | No accounts and no real names. Balls get names like "Lucky Otter". |
| Helpers without training | Hold S for two seconds: new day, golden ball, day film, save and load. |

![The second screen: all nine holes with every ball, the player's name, place and time, and the ten best times](docs/pictures/second-screen.png)

## How it works

- **A race is a list of swipes**: when the ball was held and let go, the direction, and the power. That is about 300 bytes.
- **The physics repeats it exactly.** It runs in steps of 1/120 of a second and uses only calculations that every browser does in the same way. Even sine and cosine are its own. So the crowd is not a film and not invented: it is the same swipes, played again.
- **The second screen gets only the movements of the hand** and runs the same physics itself, a quarter of a second behind the player.
- **Slow computers get a less sharp picture**, not a jerky ball.

Fast golf against the recordings of other people is not new: [Speedy Golf](https://store.steampowered.com/app/1443330/Speedy_Golf/), for example, does it for players at home. We did not find one that is made for a booth: today's visitors as the crowd, a second screen without a network, and a game that explains and resets itself.

## Who made what

The rules ask for at least one JetBrains tool. We used Junie, the coding agent from JetBrains, together with a second AI agent. Here is who did what, and [`docs/log.md`](docs/log.md) has every step, with the mistakes.

| Part | Made by |
|---|---|
| Idea | proposed by an AI agent, chosen by the author after two others were dropped |
| Project skeleton, build into one file, first GitHub workflow | Junie in WebStorm |
| Physics and recordings: [`src/sim`](src/sim) | Junie CLI |
| Repair of hole 5, with a test tool of its own, repairs of the end card, and some small ones | Junie CLI |
| Six mistakes that nobody had seen | found by Junie CLI |
| All other code, the texts and the film | a second AI agent |
| Direction, decisions, playtests with friends | the author |

**The story of Junie and its 1,500 robot golfers is in [`AI_SHOWCASE.md`](AI_SHOWCASE.md)**, a short case study. [The long version](docs/ai-story.md) has every table and every mistake, and [`docs/junie`](docs/junie) holds Junie's own records of its sessions. How we measured things, and what the numbers do not say, is in [`docs/method.md`](docs/method.md).

## Run it

You need Node 22.18 or newer.

```bash
npm install
npm run dev       # play at http://localhost:5173
npm run build     # makes the booth file: dist/index.html
npm run check     # types, unit tests, build
npm run lab       # 2,000 robot golfers check the course, in about a minute
npm run e2e       # whole races in a real browser; run "npx playwright install chromium" once before
```

In WebStorm, the run configurations Play, Tests, Check and Booth file do the same.

## At the booth

1. **Get the file.** On the [web page](https://yogesh4216.github.io/par-in-the-sky/) press "Staff", then "Download the booth file". Copy it to the computer of the booth. From now on you need no network.
2. **Open it** in Chrome or Edge. The day starts empty, with 60 grey robots.
3. **Second screen:** press "Second screen", drag the new window to the other monitor and double-click it for full screen. An upright monitor works, too: the page has a layout of its own for it.
4. **First screen:** hold S for two seconds. There you find full screen and sound. An upright touch screen works, too.
5. **Golden ball:** let a guest or somebody from your team set a time. Everybody races it, and the end card says who beat it.
6. **In the evening:** play the day film, with all balls of the day at once. Then save the day file.

<img src="docs/pictures/second-screen-upright.jpg" width="300" alt="The second screen on an upright monitor: the nine holes in two columns with every ball on them, then the player's name, place and time, then the ten best times">

*The second screen on an upright monitor.*

If the computer crashes, open the file again: the day is still there. Keep the game open in one window only. `npm run report -- the-file.day.json` tells you which holes were too hard for your visitors.

## Where to find things

| Folder | What is in it |
|---|---|
| `src/sim` | physics and recordings |
| `src/holes` | one file for each hole |
| `src/game`, `src/view`, `src/input` | one visit from title to end card, drawing, reading the hand |
| `src/board`, `src/day` | second screen, saved day |
| `src/robots`, `tools` | robot golfers, the lab, Junie's test tool, the report about a day |
| `.junie`, `docs/junie` | rules, skills and tool settings for Junie, and the records of its sessions |
| `video` | how the film was made: a script films the real game |
| `tests`, `e2e` | unit tests, and whole races in the engines of Chrome, Firefox and Safari |

## Licence

[MIT](LICENSE). The fonts Lilita One, Barlow and Barlow Condensed are under the Open Font License, and its text stands at the end of the game file. All pictures and sounds are made by the code in this repository.
