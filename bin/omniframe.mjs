#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { renderProject, PRESETS, MAX_DURATION_SECONDS } from '../src/engine/timeline.mjs';
import { generateContactSheet } from '../src/engine/inspect.mjs';
import { findChromeExecutable } from '../src/engine/browser.mjs';
import { findBlenderExecutable } from '../src/engine/blender.mjs';

function parseArgs(argv) {
  const positional = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const [k, v] = arg.slice(2).split('=');
      flags[k] = v !== undefined ? v : (argv[i + 1] && !argv[i + 1].startsWith('-') ? argv[++i] : true);
    } else if (arg.startsWith('-') && arg.length === 2) {
      flags[arg.slice(1)] = argv[i + 1] && !argv[i + 1].startsWith('-') ? argv[++i] : true;
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function printHelp() {
  console.log(`
OmniFrame — Dynamic Multi-Renderer Video-as-Code Engine (up to ${MAX_DURATION_SECONDS}s / 3 min)

Usage:
  omniframe render <project.json|scene.html> -o <out.mp4> [options]
  omniframe inspect <video.mp4> -o <contact-sheet.png> [--cols 4 --rows 2]
  omniframe doctor
  omniframe presets

Render Options:
  -o, --output <path>       Output MP4 path (default: ./output.mp4)
  --format <preset>         9:16 | 16:9 | 1:1 | 9:16-hd | 9:16-preview | 16:9-preview
  --width <px>              Override output width
  --height <px>             Override output height
  --fps <n>                 Frames per second (default: 30)
  --duration <sec>          Duration when rendering a single .html scene
  --max-duration <sec>      Max total video duration in seconds (default: 180)
  --concurrency <1-4>       Parallel scene workers (default: 2)
  --no-cache                Disable per-scene render cache
  --crf <n>                 H.264 quality (lower = sharper, default: 18)
  --voiceover <path>        Voiceover audio file (.wav/.mp3)
  --music <path>            Background music track (auto-ducked under voiceover)
  --music-volume <0..1>     Background music volume before ducking (default: 0.22)
`);
}

async function main() {
  const [cmd, ...rest] = process.argv.slice(2);
  const { positional, flags } = parseArgs(rest);

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    printHelp();
    return;
  }

  if (cmd === 'presets') {
    console.table(PRESETS);
    return;
  }

  if (cmd === 'doctor') {
    const chrome = findChromeExecutable();
    let ffmpegVer = 'NOT FOUND';
    let edgeTts = 'not installed (optional: pip install edge-tts)';
    try {
      ffmpegVer = execSync('ffmpeg -version', { encoding: 'utf8' }).split('\n')[0];
    } catch {}
    try {
      edgeTts = execSync('edge-tts --version', { encoding: 'utf8' }).trim();
    } catch {}
    console.log('Node:     ', process.version);
    console.log('Chrome:   ', chrome || 'Using Playwright bundled Chromium');
    console.log('FFmpeg:   ', ffmpegVer);
    const blender = findBlenderExecutable();
    let blenderInfo = 'not installed (optional: required only for renderer: "blender" scenes)';
    if (blender) {
      try {
        blenderInfo = `${execSync(`"${blender}" --version`, { encoding: 'utf8' }).split('\n')[0].trim()} (${blender})`;
      } catch {
        blenderInfo = blender;
      }
    }
    console.log('Edge-TTS: ', edgeTts);
    console.log('Blender:  ', blenderInfo);
    return;
  }

  if (cmd === 'render') {
    const input = positional[0];
    if (!input || !fs.existsSync(input)) {
      console.error(`Error: Input file not found: ${input || '(none)'}`);
      process.exit(1);
    }
    const started = Date.now();
    const result = await renderProject(input, {
      output: flags.o || flags.output || 'output.mp4',
      format: flags.format,
      width: flags.width ? Number(flags.width) : undefined,
      height: flags.height ? Number(flags.height) : undefined,
      fps: flags.fps ? Number(flags.fps) : undefined,
      duration: flags.duration ? Number(flags.duration) : undefined,
      maxDuration: flags['max-duration'] ? Number(flags['max-duration']) : undefined,
      concurrency: flags.concurrency ? Number(flags.concurrency) : undefined,
      cache: flags['no-cache'] ? false : true,
      crf: flags.crf ? Number(flags.crf) : undefined,
      voiceover: flags.voiceover,
      music: flags.music,
      musicVolume: flags['music-volume'] ? Number(flags['music-volume']) : undefined,
      onSceneStart: ({ index, total, scene, cached }) => {
        const tag = cached ? ' (cached)' : '';
        console.log(`[omniframe] Scene ${index + 1}/${total}: ${scene.file} (${scene.duration}s)${tag}`);
      },
      onProgress: ({ frame, totalFrames, sceneFile }) => {
        if (frame === totalFrames) {
          console.log(`[omniframe]   ✓ ${sceneFile} (${totalFrames} frames)`);
        }
      },
    });
    const elapsed = ((Date.now() - started) / 1000).toFixed(1);
    console.log(
      `[omniframe] Done in ${elapsed}s -> ${result.outputPath} (${result.width}x${result.height} @ ${result.fps}fps, ${result.duration.toFixed(2)}s, audio=${result.hasAudio})`
    );
    return;
  }

  if (cmd === 'inspect') {
    const video = positional[0];
    if (!video || !fs.existsSync(video)) {
      console.error(`Error: Video file not found: ${video || '(none)'}`);
      process.exit(1);
    }
    const out = flags.o || flags.output || path.join(path.dirname(video), 'contact-sheet.png');
    const res = await generateContactSheet(video, out, {
      cols: flags.cols ? Number(flags.cols) : 4,
      rows: flags.rows ? Number(flags.rows) : 2,
      tileWidth: flags.tileWidth ? Number(flags.tileWidth) : 360,
    });
    console.log(`[omniframe] Contact sheet saved -> ${res.outputPath} (${res.cols}x${res.rows}, ${res.duration.toFixed(2)}s)`);
    return;
  }

  console.error(`Unknown command: ${cmd}`);
  printHelp();
  process.exit(1);
}

main().catch((err) => {
  console.error('[omniframe] Fatal error:', err.message);
  process.exit(1);
});
