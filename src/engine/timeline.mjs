import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { launchHeadlessBrowser } from './browser.mjs';
import { renderSceneToVideo } from './render.mjs';
import { renderBlenderSceneToVideo } from './blender.mjs';
import { resolveVoiceover, mixAudioTracks, probeDuration } from './audio.mjs';

export const MAX_DURATION_SECONDS = 180; // 3-minute max generation ceiling

export const PRESETS = {
  '9:16': { width: 1080, height: 1920 },
  '16:9': { width: 1920, height: 1080 },
  '1:1': { width: 1080, height: 1080 },
  '9:16-hd': { width: 720, height: 1280 },
  '9:16-preview': { width: 540, height: 960 },
  '16:9-preview': { width: 960, height: 540 },
};

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    const proc = spawn('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    proc.stderr.on('data', (d) => (err += d.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg failed (${code}):\n${err.slice(-1500)}`));
    });
  });
}

function sceneHash(projectDir, scene, { width, height, fps, crf, encodePreset }) {
  const absScene = path.resolve(projectDir, scene.file);
  const content = fs.existsSync(absScene) ? fs.readFileSync(absScene, 'utf8') : '';
  return crypto
    .createHash('sha1')
    .update(JSON.stringify({ content, scene, width, height, fps, crf, encodePreset }))
    .digest('hex')
    .slice(0, 14);
}

async function stitchClips({ clips, durations, transitions, audioPath, outputPath, fps, crf, preset }) {
  fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });

  const hasTransitions = clips.length > 1 && transitions.some((tr) => tr && tr.type && tr.type !== 'none' && (tr.duration ?? 0) > 0);

  if (clips.length === 1 && !audioPath) {
    fs.copyFileSync(clips[0], outputPath);
    return;
  }

  // For long 3-minute timelines with hard cuts (or many scenes), use concat demuxer to stay low-RAM
  if (!hasTransitions && clips.length > 1) {
    const listFile = path.join(path.dirname(clips[0]), 'concat-list.txt');
    fs.writeFileSync(listFile, clips.map((c) => `file '${c.replace(/'/g, "'\\''")}'`).join('\n'));
    const args = ['-y', '-f', 'concat', '-safe', '0', '-i', listFile];
    if (audioPath) {
      args.push('-i', audioPath, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest');
    } else {
      args.push('-c', 'copy');
    }
    args.push('-movflags', '+faststart', outputPath);
    await runFfmpeg(args);
    return;
  }

  const args = ['-y'];
  for (const clip of clips) {
    args.push('-i', clip);
  }
  if (audioPath) {
    args.push('-i', audioPath);
  }

  const filterParts = [];
  let currentLabel = '[0:v]';
  let cumulativeDuration = durations[0];

  if (clips.length > 1) {
    for (let i = 1; i < clips.length; i++) {
      const tr = transitions[i - 1] || { type: 'fade', duration: 0.25 };
      const trDur = Math.min(tr.duration ?? 0.25, durations[i - 1] / 2, durations[i] / 2);
      const offset = Math.max(0, cumulativeDuration - trDur);
      const outLabel = i === clips.length - 1 ? '[vout]' : `[v${i}]`;
      filterParts.push(
        `${currentLabel}[${i}:v]xfade=transition=${tr.type || 'fade'}:duration=${trDur.toFixed(3)}:offset=${offset.toFixed(3)}${outLabel}`
      );
      currentLabel = outLabel;
      cumulativeDuration += durations[i] - trDur;
    }
  } else {
    filterParts.push('[0:v]null[vout]');
  }

  args.push('-filter_complex', filterParts.join(';'));
  args.push('-map', '[vout]');

  if (audioPath) {
    args.push('-map', `${clips.length}:a`, '-c:a', 'aac', '-b:a', '192k', '-shortest');
  }

  args.push(
    '-r', String(fps),
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', String(crf),
    '-preset', preset,
    '-movflags', '+faststart',
    outputPath
  );

  await runFfmpeg(args);
}

export async function renderProject(inputPath, options = {}) {
  const absInput = path.resolve(inputPath);
  const ext = path.extname(absInput).toLowerCase();

  let projectDir;
  let manifest;

  if (ext === '.json') {
    projectDir = path.dirname(absInput);
    manifest = JSON.parse(fs.readFileSync(absInput, 'utf8'));
  } else if (ext === '.html') {
    projectDir = path.dirname(absInput);
    manifest = {
      name: path.basename(absInput, '.html'),
      fps: options.fps || 30,
      preset: options.preset || '9:16',
      scenes: [
        {
          id: 'main',
          file: path.basename(absInput),
          duration: options.duration || 4,
          props: options.props || {},
        },
      ],
    };
  } else {
    throw new Error(`Unsupported input: ${inputPath}. Pass a project.json or .html scene file.`);
  }

  const maxDuration = options.maxDuration ?? manifest.maxDuration ?? MAX_DURATION_SECONDS;
  const totalRawDuration = manifest.scenes.reduce((acc, s) => acc + (s.duration || 3), 0);
  if (totalRawDuration > maxDuration) {
    throw new Error(
      `Total scene duration (${totalRawDuration.toFixed(1)}s) exceeds maxDuration (${maxDuration}s).`
    );
  }

  const presetDims = PRESETS[options.format || manifest.preset || '9:16'] || PRESETS['9:16'];
  const width = options.width || manifest.width || presetDims.width;
  const height = options.height || manifest.height || presetDims.height;
  const fps = options.fps || manifest.fps || 30;
  const crf = options.crf ?? manifest.crf ?? 18;
  const encodePreset = options.encodePreset || manifest.encodePreset || 'veryfast';
  const concurrency = Math.max(1, Math.min(4, options.concurrency ?? manifest.concurrency ?? 2));
  const useCache = options.cache !== false;
  const cacheDir = useCache ? path.join(projectDir, '.omniframe-cache') : null;
  if (cacheDir) fs.mkdirSync(cacheDir, { recursive: true });

  const outputPath = path.resolve(options.output || path.join(projectDir, 'output.mp4'));
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniframe-'));
  let browser = null;
  let browserPromise = null;
  const getBrowser = () => {
    if (!browserPromise) browserPromise = launchHeadlessBrowser().then((b) => (browser = b));
    return browserPromise;
  };

  try {
    const clips = new Array(manifest.scenes.length);
    const durations = manifest.scenes.map((s) => s.duration || 3);
    const transitions = manifest.scenes.map((s) => s.transition ?? { type: 'fade', duration: 0.25 });

    // Parallel worker queue for fast multi-scene / up-to-3-minute renders
    let nextIndex = 0;
    const worker = async () => {
      while (nextIndex < manifest.scenes.length) {
        const i = nextIndex++;
        const scene = manifest.scenes[i];
        const duration = durations[i];

        const hash = sceneHash(projectDir, scene, { width, height, fps, crf, encodePreset });
        const cachedClip = cacheDir ? path.join(cacheDir, `${hash}.mp4`) : null;
        const clipPath = cachedClip || path.join(tempDir, `scene-${String(i).padStart(3, '0')}.mp4`);

        if (cachedClip && fs.existsSync(cachedClip) && fs.statSync(cachedClip).size > 4096) {
          if (options.onSceneStart) {
            options.onSceneStart({ index: i, total: manifest.scenes.length, scene, cached: true });
          }
          clips[i] = cachedClip;
          continue;
        }

        if (options.onSceneStart) {
          options.onSceneStart({ index: i, total: manifest.scenes.length, scene, cached: false });
        }

        const isBlender = scene.renderer === 'blender' || path.extname(scene.file || '').toLowerCase() === '.py';
        if (isBlender) {
          await renderBlenderSceneToVideo({
            projectDir,
            sceneFile: scene.file,
            blendFile: scene.blendFile || null,
            engine: scene.engine || 'BLENDER_EEVEE_NEXT',
            samples: scene.samples ?? 16,
            outputPath: clipPath,
            width,
            height,
            fps,
            duration,
            crf,
            preset: encodePreset,
            props: scene.props || {},
            onProgress: options.onProgress,
          });
        } else {
          const activeBrowser = await getBrowser();
          await renderSceneToVideo({
            browser: activeBrowser,
            projectDir,
            sceneFile: scene.file,
            outputPath: clipPath,
            width,
            height,
            fps,
            duration,
            crf,
            preset: encodePreset,
            props: scene.props || {},
            onProgress: options.onProgress,
          });
        }

        clips[i] = clipPath;
      }
    };

    const workers = Array.from({ length: Math.min(concurrency, manifest.scenes.length) }, () => worker());
    await Promise.all(workers);

    // Calculate final video duration accounting for xfade overlaps
    let finalDuration = durations[0];
    for (let i = 1; i < durations.length; i++) {
      const tr = transitions[i - 1];
      const overlap = tr && tr.type && tr.type !== 'none' ? Math.min(tr.duration ?? 0.25, durations[i - 1] / 2, durations[i] / 2) : 0;
      finalDuration += durations[i] - overlap;
    }

    // Resolve optional TTS voiceover + background music with automatic sidechain ducking
    const audioCfg = typeof manifest.audio === 'object' && manifest.audio !== null ? manifest.audio : {};
    const voiceSpec = options.voiceover || audioCfg.voiceover || audioCfg.tts || null;
    const musicSpec = options.music || audioCfg.music || (typeof manifest.audio === 'string' ? manifest.audio : null);

    let mixedAudioPath = null;
    if (voiceSpec || musicSpec) {
      const resolvedVo = voiceSpec ? await resolveVoiceover(voiceSpec, projectDir, tempDir) : null;
      const resolvedMusic = musicSpec ? path.resolve(projectDir, musicSpec) : null;
      if (resolvedMusic && !fs.existsSync(resolvedMusic)) {
        throw new Error(`Background music file not found: ${resolvedMusic}`);
      }
      const mixOut = path.join(tempDir, 'mixed-audio.m4a');
      mixedAudioPath = await mixAudioTracks({
        voiceoverPath: resolvedVo ? resolvedVo.audioPath : null,
        musicPath: resolvedMusic,
        targetDuration: finalDuration,
        outputPath: mixOut,
        musicVolume: options.musicVolume ?? audioCfg.musicVolume ?? 0.22,
        fadeIn: audioCfg.fadeIn ?? 0.35,
        fadeOut: audioCfg.fadeOut ?? 0.9,
        normalizeLufs: audioCfg.normalizeLufs !== false,
      });
    }

    await stitchClips({
      clips,
      durations,
      transitions,
      audioPath: mixedAudioPath,
      outputPath,
      fps,
      crf,
      preset: encodePreset,
    });

    const actualDuration = await probeDuration(outputPath);

    return {
      outputPath,
      width,
      height,
      fps,
      duration: actualDuration,
      sceneCount: manifest.scenes.length,
      hasAudio: Boolean(mixedAudioPath),
    };
  } finally {
    if (browser) await browser.close();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}
