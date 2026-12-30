# The film

[The film](https://youtu.be/tS90vaqnh9g) (2 minutes 21 seconds, Full HD, 60 pictures a second) is made by a script, from the real game.

- **The windows in the film are the real pages.** `clock.js` holds their clock, and `film.ts` moves it on by 1/60 second for each picture. So nothing stutters, however slow the computer is.
- **A script moves the hand.** `screen.ts` plays a planned race with ordinary pointer events, and the game reads them like any other hand.
- **"Network: off" is real.** At that moment the browser goes offline.
- **The 1,500 robots on hole 5 are the robots of the lab.** `junie-hole-5.jsonl` is the log of Junie's real run. `swarm.ts` plays its four shapes again and stops if one number differs.
- **The days with visitors are simulated** with robots, and the film says so.
- **Music and small sounds** are made in `sound.ts`, note by note. The sounds of the game come from the game.
- **The voice** is [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), an open speech model (Apache 2.0).

## Make it again

You need ffmpeg and, for the voice, Python. It takes about ten minutes on four cores. Everything lands in `video/out`.

```bash
node video/swarm.ts       # where every robot was on hole 5
python video/speak.py     # the voice, see the note at the top of the file
node video/film.ts        # pictures and sounds of all scenes
node video/join.ts        # music, mix, one file
```

`node video/film.ts board --look 2,9.5` only takes pictures of these two seconds of one scene.
