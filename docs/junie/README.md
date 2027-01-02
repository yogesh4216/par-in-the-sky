# Junie's own records

Junie CLI keeps a record of every session: what it read, which tool it called, every change and every test. These are the records of its jobs in this project. We only shortened the name of the folder on our computer.

| Record | The job | Time |
|---|---|---|
| [1. The physics](1-physics.md) | Write `src/sim` against 78 checks that were there first. 9 failures, then 8, then none. | 27 minutes |
| [2. Hole 5](2-hole-5.md) | "Hole 5 fails rule C. Fix it. Do not commit." Four versions tested, one change taken back. | 28 minutes |
| [3. Look for bugs](3-look-for-bugs.md) | Eight green tests and "no bug". We did not accept that. | 17 minutes |
| [4. Seven failing tests](4-seven-failing-tests.md) | Two right repairs, both taken back at the end. We kept them. | 32 minutes |
| [5. The same seven tests again](5-seven-failing-tests-again.md) | Same prompt, same code, bigger models: all seven green. The repair of the tip is in the game. | 32 minutes |
| [6. Look for bugs again](6-look-for-bugs-again.md) | The question of job 3 once more, with a better skill and bigger models. Three mistakes that nobody had seen, each with a test that fails. | 82 minutes |
| [7. Repair what it found](7-repair-what-it-found.md) | A repair that is in the game now. One of four rules was missed, and the report was greener than the tests. | 18 minutes |
| [8. Look for bugs in the screens](8-look-for-bugs-in-the-screens.md) | The same question for the cards, the lists, the staff panel and the second screen. Two mistakes that nobody had seen, but tests that do not prove them. | 87 minutes |
| [9. Repair the screens](9-repair-the-screens.md) | A repair that was right after eight minutes, and twenty more because of our shaky tests. | 28 minutes |
| [10. Look for bugs in the drawing](10-look-for-bugs-in-the-drawing.md) | The same question for the drawing and the sounds. Two mistakes, and one of them nobody had seen. | 90 minutes, our limit |
| [11. Repair the light](11-repair-the-light.md) | Right after 17 minutes. Then the tests looked at an old page, and Junie changed it two more times. | 34 minutes |
| [12. Repair the light again](12-repair-the-light-again.md) | The same job after we had closed that trap. One version, and it is in the game. | 11 minutes |

Junie CLI ran with free models. In jobs 1, 2, 5, 6, 8 and 10, bigger ones did most of the work. In jobs 3 and 4 the smallest one worked almost alone, because the others had used up their calls for the day. In job 7, bigger ones read most of the code, and two small ones wrote the repair. In jobs 9, 11 and 12, the smallest one gave most of the answers: 27 of 46, 42 of 51, and 38 of 43. One more try at job 3, with the better skill but the smallest model, was stopped after 21 minutes without a result. The [work log](../log.md) says more about it.

Junie's first job, the project skeleton, ran inside WebStorm on December 24, so there is no file here. Junie's own notes about it are the first two entries of the [work log](../log.md).

The story around these records: [the short one](../../AI_SHOWCASE.md), and [the long one](../ai-story.md).
