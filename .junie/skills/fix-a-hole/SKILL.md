---
name: fix-a-hole
description: Repairs a golf hole that is unfair, too slow or fails one of the course rules, by testing it with robot golfers after every change. Use it whenever a hole in src/holes should change.
---

# Fix a hole

The tools of `robot-lab` play a hole with 1,500 robots in about three seconds. Let them decide, not your feeling.

1. Call `test_hole` for the hole and write down the numbers.
2. Call `show_hole` and look at where balls fall (red) and stop (blue). Say in one sentence what the problem is.
3. Change **one thing** in the file of that hole in `src/holes`: one part moved, removed, wider or longer. All numbers are explained in section 4 of `docs/spec.md`. Do not touch the physics, the robots, the rules or another hole.
4. Call `test_hole` again. Keep the change if it helped, otherwise take it back. Then go on with step 2.
5. Stop after five changes, or as soon as rule C passes with some room (3% or less).
6. Call `test_course` once. All five rules must pass.

The hole has to stay a good hole:

- It keeps its name, its tee, its cup and its idea. A pinball hole without bumpers is not a pinball hole.
- Typical robots should not make a hole in one in more than half of all tries.
- Land stays inside the course area, 1000 × 620, with 30 units to every side.

At the end report a table with one line per change: what you changed, and for beginners how many were moved on, how many fell, and their middle time, before and after. Add the same table to `docs/log.md`.
