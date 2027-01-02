# Par in the Sky: what to build

Origin: a throwaway prototype and this document were made with an AI agent. The code in this repository is new. Junie and a second AI agent wrote it, and `docs/log.md` says who wrote what. Physics rules, hole shapes and reference shots below come from the prototype, because that is the version people tried.

Last big change: December 29, after two friends had tried the prototype. Changes since the first version are marked with **New**, the later ones with their day.

## 1. The game

A one-minute golf race for event booths. The player presses the ball and flicks it, over nine small greens on clouds. (On the screen we say "swipe", because everybody knows that word from their phone.) Everyone who played today races along as a recorded ball. The clock never stops. A second screen shows all nine holes with every ball on them.

It has to work for someone who has never seen it, with a crowd behind them, on a computer with no Wi-Fi, all day, without staff touching it.

## 2. One visit

1. **Title.** Today's balls race in the background. A card shows the name, the goal, who is who, and a start lane with a ball. Flicking that ball starts the race, so the start teaches the control. Clicking the flag or pressing Enter also starts. **New:** the goal comes first ("Get your ball into 9 holes. Be the fastest!"), then a picture of the visitor's own ball next to "You" and the other balls next to what they are. Both first players had not understood the goal.
2. **Countdown.** 3, 2, 1 in about two seconds, then "Go!".
3. **Race.** Nine holes. Always visible: clock, hole number, live rank ("37th of 240"). When a ball drops, the next hole slides in. **New:** until the first shot, the visitor's ball has a tag "You" and a light finger shows the movement.
4. **End card.** Rank, time, difference to par, holes in one, the player's ball name, one tip. Buttons: "Race again" and "Next player".
5. **Reset.** Back to the title after 25 seconds without input in a race, or 30 seconds on the end card. A race stops at 120 seconds. **New on Dec 30:** a ball that has dropped by then still counts. A ball that is still rolling does not count, neither on the card nor in the day report. **New on Dec 31:** the card "Time's up" counts a hole as done only if the ball went in. A hole that ended because its 20 seconds were over is not done.

**Par** is the middle time of today's visitors. **New:** until five of them have finished, the robots set par, and the card says so. **New on Dec 31:** the time between two balls is worked out from the times that people read, so the numbers on a card always add up: 62.5 s and par 55.8 s are 6.7 s apart, also when it is 6.64 s to the 1/120 of a second. And today's players are everybody who played, also those whose two minutes ran out: the same number stands beside the game, on the second screen and on the end card ("Among today's 5 players you are 2nd"). **The tip** says how the flicks missed. A miss is every flick that did not put the ball into the cup: the ball stayed out, or it fell, or the visitor caught it before it could drop. **New on Dec 30:** for every miss, work out what would have put the ball into the cup before the visitor really finished the hole, or before the race was stopped. At the same moment is not before. First look whether the ball only had to roll on. If so, the miss counts for "let the ball roll longer" and for nothing else. If not, replay the flick aimed 2 to 8 degrees left or right, 6 to 24% softer, or 6 to 28% harder. Report the one change that would have saved the most misses, if it is at least two. With equal numbers the first one in this list wins. If no change helps twice, say so and claim nothing else. Do not say the game improves aim. **New on Dec 31:** somebody who never swiped has missed nothing, but gets no praise for it. The card then says: "Tip: swipe your ball to the flag. A tap does not move it."

**Names.** Every race gets a random two-word name such as "Lucky Otter". Nobody types anything, and no personal data is stored. No name repeats within a day.

## 3. Physics

Fixed steps of 1/120 second, called ticks. Units are pixels at reference size. The course area is 1000 × 620, x to the right, y down.

Inside the simulation use only + − × ÷ and `Math.sqrt`, `abs`, `min`, `max`, `floor`, `round`. Browsers may round `Math.sin`, `cos`, `pow` and `hypot` differently, and then a recorded race would end differently. So write sine and cosine as a series (error below 1e-8).

| Name | Value |
|---|---|
| Ball radius | 13 |
| Cup radius | 25 |
| Launch speed | 160 + 1390 × power, power 0 to 1 |
| Rolling slowdown | (1.05 × speed + 80) per second; 0.62 in place of 1.05 inside a bowl |
| Time limit per hole | 2400 ticks (20 s) |

A ball has: hole, x, y, vx, vy, height z, vz, mode (rolling, air, falling, holed, done), timer, spot (where it was last flicked), held, hole start tick, split times, falls.

**One tick of one ball, in this order.** `t` is the race tick, starting at 0. "Stop" means this tick is finished.

1. Done: stop.
2. Not holed, and t − hole start ≥ 2400: the ball is moved on. Mode holed, timer 84, not held, split = t. Stop.
3. Holed: timer − 1. At 0: after hole 9 the mode is done and the end time is t; otherwise put the ball at rest on the next tee, spot = tee, hole start = t. Stop.
4. Falling: timer − 1. At 0 the ball is at rest on its spot, rolling. Otherwise move it at half speed. Stop.
5. Held: stop.
6. Air: move x and y; vz − 1500/s; move z. When z ≤ 0: z = 0. Over land: vx and vy × 0.82, and if 0.28 × |vz| is over 70 that is the new upward vz, otherwise it rolls. Not over land: it falls (mode falling, timer 66, falls + 1). Stop.
7. Rolling:
   1. Speed 0 on a hole without tilt, bowl or gate: stop.
   2. Add up the pull. Tilt: its vector. Bowl: 520 toward the cup inside the bowl radius. No bowl: 150 toward the cup when closer than 95.
   3. Grass holds slow balls: speed under 6, pull under 160, no bowl, and (95 or more from the cup, or the hole tilts): velocity 0. Without a gate stop here; with a gate continue with no pull.
   4. Add the pull to the velocity, then take off the rolling slowdown (never below 0), then move.
   5. Ramp: crossing `ramp.x` from left to right, between `top` and `bottom`, with vx over 300: mode air, vz = half of vx but at most 560, z = 0.01. Stop.
   6. Walls: a line with half-thickness 7 and bounce 0.72. The gate bar: a vertical line at `gate.x`, 60 up and 60 down from its centre, half-thickness 9, bounce 0.6. Its centre is y + swing × w(t / 120 / seconds), where w goes in straight lines from −1 to 1 and back once per period. When the ball is closer to the line than half-thickness + 13, push it out to exactly that distance. If it was moving in, take off (1 + bounce) × that inward speed along the normal.
   7. Bumpers: circles. A ball closer than radius + 13 goes to the edge. If it was moving in, it leaves along the normal at 95% of that speed, at least 360.
   8. Cup: the radius is 25 and grows by 4 a second from second 8 on the hole, up to 73. If the ball was within radius + 4 before this move, is inside the radius now, and its speed is under 640 × (1 − 0.55 × (distance / radius)²): mode holed, timer 84, split = t, ball in the cup. Stop.
   9. Cloud edge: s is the signed distance to the land, negative inside, measured at the ball's centre. If s > −9, take the outward normal (differences at ±1.5) and the outward speed. Outward speed above 0 and under 300: soft edge, take off 1.4 × outward speed along the normal and move the ball back by s + 9. Otherwise, if s > 5, it falls.

**Pressing** a rolling ball holds it still at once, also while it moves. **Flicking** sets the velocity from angle and power and makes this place its spot. Angle 0 points right, and angles grow clockwise on screen. Round angles to 4 decimals and power to 3 before use, so a recording repeats exactly.

## 4. Holes

`land` holds circles [x, y, r] and thick lines [x0, y0, x1, y1, r]. `walls` are [x0, y0, x1, y1]. `bumpers` are [x, y, r]. Each hole becomes its own file in `src/holes/`.

```json holes
[
{"name":"First tee","tee":[130,310],"cup":[760,310],"land":[[130,310,790,310,125]]},
{"name":"Corner","tee":[130,470],"cup":[800,160],"land":[[130,470,640,470,95],[640,470,640,250,95],[640,160,830,160,95],[640,250,640,160,95]],"walls":[[668,566,736,498],[736,498,736,330]]},
{"name":"Leap","tee":[120,310],"cup":[830,310],"land":[[120,310,380,310,92],[700,310,840,310,128]],"ramp":{"x":440,"top":226,"bottom":394}},
{"name":"Side hill","tee":[130,190],"cup":[810,330],"land":[[130,210,820,330,150]],"tilt":[0,150]},
{"name":"Pinball","tee":[120,310],"cup":[840,310],"land":[[130,310,300,310,120],[480,310,640,310,205],[820,310,850,310,120]],"bumpers":[[430,230,34],[430,390,34],[560,310,38],[680,210,34],[680,410,34]]},
{"name":"Tightrope","tee":[130,310],"cup":[840,310],"land":[[130,310,160,310,110],[160,310,800,310,40],[830,310,850,310,125]]},
{"name":"Gate","tee":[120,310],"cup":[830,310],"land":[[120,310,860,310,135]],"walls":[[620,175,620,214],[620,406,620,445]],"gate":{"x":620,"y":310,"swing":92,"seconds":2.4}},
{"name":"Zigzag","tee":[120,420],"cup":[850,200],"land":[[120,310,870,310,190]],"walls":[[340,500,340,250],[580,120,580,370],[120,122,870,122],[120,498,870,498]]},
{"name":"Cloud nine","tee":[110,310],"cup":[760,310],"land":[[110,310,260,310,88],[760,310,215]],"ramp":{"x":318,"top":230,"bottom":390},"bowl":{"radius":215,"pull":520}}
]
```

**New, hole 5:** the block above keeps the first shape, because the reference shots belong to it. That shape failed rule C (section 9), and Junie repaired it with the robot lab. Now `land` is `[[130,310,400,310,120],[400,310,640,310,250],[820,310,850,310,120]]`: the start meets the middle, and the middle is wider. The file in `src/holes` counts.

**Reference shots.** `reference-shots.json` holds 63 single flicks and 3 full races from the prototype. A shot starts at rest at x, y with hole start = `startTick`. It is flicked, then ticks run from `startTick` until the ball is in the cup, falls, or lies still. `ticks` counts them. In a race, each flick is [tick pressed, tick released, angle, power]. Within one tick: first the release, then the press, then the physics. Keep a copy of the nine original holes in the test folder and run the reference shots and races against that copy. Then the real holes can change later without touching these numbers.

## 5. Reading the flick

- Press within 46 units of the ball (at least 34 px on screen) to hold it. **New:** a ball that has just been shot cannot be held before it has moved on, even if a stalled screen still shows it in its old place.
- The ball leaves when the pointer crosses a ring around the press point. The ring is 62 units, never under 30 or over 60 px. Releasing earlier also shoots, if the pointer moved 12 px or more.
- Direction: from the press point to the crossing point. Speed: the slope at the crossing, from a curve fitted to the last 40 ms of samples. Use the browser's combined events (`getCoalescedEvents`), so fast mice give all their samples.
- Power = min(1, (speed ÷ 5.5)^0.7), with speed in stage heights per second. A stage height is the shorter side of the play area. Under 0.22 the ball is put down, not shot.
- Trackpads: tap the ball, then move without holding, within 1.6 seconds.
- Portrait phones show the course standing up, tee at the bottom.
- On wide windows, a bar beside the game shows the map with all balls and the best times. On an upright touch screen (at least 1000 px wide, and one and a half times as high) the bar lies across the top. With a second screen open there is no bar.
- **New:** dragging never selects text, scrolls the page or opens a menu.
- **New, keyboard:** the left and right arrow keys turn the aim, which starts at the cup. Holding the space bar holds the ball and builds up power, from nothing to full in 1.3 seconds and down again. Letting go shoots. The recording is the same kind of flick.

## 6. Recording and the crowd

- A race is stored as its list of flicks [tick pressed, tick released, angle, power], the name, the end tick, the start time and the course version. Power −1 means the ball was put down again.
- Playing a race back means running the same physics on the same flicks. It must end on the same tick every time. Packed, a race takes about 300 bytes (**New:** we had guessed 200), so a full day fits in the browser's storage.
- The **course version** is a hash of the nine hole files. Races from another version stay in the file but do not race, because their flicks no longer fit.
- Live rank: count the balls that are further along (hole first, then distance to the cup).
- An empty day starts with 60 robot balls in grey. Each visitor who finishes replaces one. **New on Dec 31:** a visitor whose two minutes run out leaves no ball. So the robot stays, and the course keeps its 60 balls. The rank says how many are robots: "12th of 60, 41 of them robots".
- **New:** robots have a dark visor with two bright eyes, people's balls are plain. So nobody has to read anything to tell them apart.
- **New, sample day:** opened from the web, the page starts with 239 coloured robots that stand in for visitors, so that a judge sees a full day. It says so on the title, in the race, on the end card, in the list and on the second screen. Opened from disk or with `?booth`, a day starts empty. **New on Jan 1:** the list of a sample day holds every ball of the course, also the golden one. So the place in the list is the place on the card.
- Label the ball directly ahead of the player with its name. **New on Dec 31:** it keeps the label while it jumps, and the label goes up with it. A ball that falls or is in the cup has none. The label never covers the player's own ball, also not while that one jumps. **New on Jan 1:** at the edge of a narrow screen the label moves in, so that all of it can be read.
- Show up to 1,000 balls.

## 7. Second screen

The same page with `?board`, in a second window on a second monitor. The windows talk over `BroadcastChannel`, which also works for two windows of the same file opened from disk.

**New:** only the day and the movements of the player's hand travel between the windows. The second screen runs the same physics itself, a quarter of a second behind the player. It can be closed and opened in the middle of a race.

It shows all nine holes with every ball, today's ten best times, the number of visitors, par, and the last visitor's name, time and place in that list. **New on Jan 1:** the last visitor comes from the saved day, so this line is still there after a power cut. The box at the bottom belongs to the race on the course: the player's name, place and time, and as soon as the course starts again without the player, the invitation to play. It must be readable from five metres: no text under 28 px on a Full HD monitor, lying (1920 × 1080) or upright (1080 × 1920). On an upright one, the holes stand in two columns and the list below them. Nothing that happens during the day moves the course. The current player's ball is large and has a ring.

## 8. Saved day and staff panel

- Save every race the moment it ends. After a crash or power cut the day is still there.
- The staff panel opens by holding S for two seconds, or a finger in the top left corner for three. It has: new day (asks twice), save day file, load day file, sound on or off, open second screen, record a golden ball.
- **New on Jan 1:** what goes wrong with a press in the panel stands in the panel, in our own words, until the panel closes. A question waits for its answer, and the keyboard keeps its place, also when the panel is painted again meanwhile. The sound button in the panel and the one beside the game always say the same.
- **New on Jan 1:** a warning goes when its reason is gone. Two windows with the same game warn the staff until one of them is closed. The sample day and the booth day are two games, so they do not warn each other. A new day ends the warning that a race of the old one could not be saved.
- **Golden ball:** a race by a guest or staff member, always shown in gold. The end card says whether the visitor beat it. **New on Jan 1:** the staff can take a planned recording back: "Do not record it". It is also off when the guest walks away in the middle, or when time runs out and the guest does not race again. So the next visitor never becomes the golden ball by accident. Removing a recorded one asks first, as a new day does.
- **Day film:** all of today's balls race at once, without a player, with the final table at the end.
- **New:** a new day keeps the day before as a spare, in case somebody pressed the wrong button.

## 9. Robots and the lab

Robot golfers test the holes. They see the same course and have imperfect hands. Hand errors are assumptions, not measurements of people.

| Robot | Direction error | Power error | Thinking time | Catches a ball slower than | Candidate flicks |
|---|---|---|---|---|---|
| Pro | 0.036 rad | 7% | 0.45 s | 150 | 48 × 8 |
| Typical | 0.062 rad | 11% | 0.75 s | 80 | 28 × 6 |
| Beginner | 0.10 rad | 18% | 1.15 s | 40 | 16 × 5 |

1. When the ball is slow enough, press it and think: thinking time × exp(0.28 × gauss).
2. Try candidate flicks: directions around the line to the cup, a third of them all the way round, times powers from 0.06 to 1. Simulate each one.
3. Score = seconds until the ball stops or drops. Not in the cup: add 1 + walking distance to the cup ÷ 260. A fall: add 1.55 + walking distance from the old place ÷ 260. Walking distance follows the land on a grid of 20, around walls, and may cross a ramp.
4. Score the best few again with the robot's own hand error (6, 3 or 1 samples) and take the best.
5. Add the hand error and flick. Each robot also keeps a small personal lean for the whole race (40% of its direction error, 50% of its power error).

The seed decides everything, so a lab run can be repeated.

**Rules for the course.** `npm run lab` prints one line per hole and says pass or fail for each rule.

| Rule | Limit | Prototype | **New:** this version |
|---|---|---|---|
| A. Typical robots, middle time | 45 to 75 s | 47 s | 47.9 s |
| B. Typical robots, 95% of races | under 90 s | 63 s | 60.2 s |
| C. Beginners moved on by the 20 s limit, on any one hole | at most 5% | **fails: hole 5 has 9.6%**, hole 7 has 4.8% | hole 5 has 1.1%, hole 7 has 4.8% |
| D. Share of a typical race spent on one hole | 5 to 25% | 8 to 14% | 8 to 15% |
| E. A hand with about a third less error (direction 0.040 rad, power 7%) wins against a typical one | at least 70% of races | 75% | 72.6% |

In the new code, the old hole 5 failed even more clearly, with 12.0%.

## 10. Look and sound

- A bright day: strong blue sky, white clouds with blue shadow, striped green turf, coral rails, yellow for the player. Titles in Lilita One, text in Barlow and Barlow Condensed (all under the Open Font License, packed into the build).
- The player's ball is larger, white, with a dark and yellow ring, so it stands out without colour vision. A light trail follows it. **New on Jan 1:** the trail ends in the ball also while the ball jumps on an upright phone. It shows the last 0.4 seconds of the way. **New on Jan 2:** after a fall the trail starts again where the ball comes back, so no light leads there from the edge. And when the picture changes its size, for example because somebody turns the phone, the trail stays on the course.
- Sounds are made in code: click, wall, bumper, jump, fall, cup. No music files.
- With "reduce motion" on: no sliding, no confetti.
- **New, slow computers:** when fewer than 38 pictures a second arrive, the picture gets less sharp step by step, as long as that helps. The clock and the physics never slow down.
- Nothing that resembles a Riot game. No names or logos of Riot, Cloud9, JetBrains or players inside the game.
