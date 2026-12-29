/** Joins the scenes and the sound: `node video/join.ts [scene …]` writes out/par-in-the-sky.mp4. */
import { execFileSync, spawnSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ORDER } from './order.ts';

const scenes = process.argv.length > 2 ? process.argv.slice(2) : ORDER;
const out = process.env.FILM_OUT ?? join(import.meta.dirname, 'out');
const ffmpeg = (...words: string[]) => execFileSync('ffmpeg', ['-y', '-hide_banner', '-loglevel', 'error', ...words], { cwd: out, stdio: 'inherit' });

execFileSync('node', [join(import.meta.dirname, 'sound.ts'), ...scenes], { stdio: 'inherit' });

// Two rounds: measure how loud the sound is, then bring it to the loudness that video sites use.
const raw = ['-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', 'sound.f32'];
const glue = 'acompressor=threshold=-17dB:ratio=2:attack=10:release=140:makeup=2.5dB,alimiter=limit=0.80:attack=4:release=60:level=false';
const goal = 'loudnorm=I=-14:TP=-1.2:LRA=9';
const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-nostats', ...raw, '-af', `${glue},${goal}:print_format=json`, '-f', 'null', '-'], { cwd: out, encoding: 'utf8' });
const heard = JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1));
ffmpeg(...raw, '-af', `${glue},${goal}:linear=true:measured_I=${heard.input_i}:measured_TP=${heard.input_tp}:measured_LRA=${heard.input_lra}:measured_thresh=${heard.input_thresh}:offset=${heard.target_offset}`, '-ar', '48000', '-c:a', 'pcm_s16le', 'sound.wav');

writeFileSync(join(out, 'scenes.txt'), scenes.map((name) => `file '${name}.mp4'\n`).join(''));
// The pictures come as JPEG with the colours of old television. HD video uses others.
ffmpeg('-f', 'concat', '-safe', '0', '-i', 'scenes.txt', '-i', 'sound.wav',
  '-vf', 'scale=in_color_matrix=bt601:out_color_matrix=bt709:flags=accurate_rnd+full_chroma_int', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
  '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '15', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-g', '120', '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', 'par-in-the-sky.mp4');
console.log(`loudness before: ${heard.input_i} LUFS, highest point ${heard.input_tp} dB`);
