import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync, spawn } from 'node:child_process';

/**
 * Auto-detects a local Blender executable across Windows, macOS, and Linux,
 * or respects the OMNIFRAME_BLENDER environment variable.
 */
export function findBlenderExecutable() {
  if (process.env.OMNIFRAME_BLENDER && fs.existsSync(process.env.OMNIFRAME_BLENDER)) {
    return process.env.OMNIFRAME_BLENDER;
  }

  try {
    const cmd = process.platform === 'win32' ? 'where blender' : 'which blender';
    const found = execSync(cmd, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)[0]
      .trim();
    if (found && fs.existsSync(found)) return found;
  } catch {}

  const candidates = [];
  if (process.platform === 'win32') {
    const base = 'C:\\Program Files\\Blender Foundation';
    if (fs.existsSync(base)) {
      const dirs = fs.readdirSync(base).sort().reverse();
      for (const d of dirs) {
        candidates.push(path.join(base, d, 'blender.exe'));
      }
    }
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Blender.app/Contents/MacOS/Blender');
  } else {
    candidates.push('/usr/bin/blender', '/usr/local/bin/blender', '/snap/bin/blender');
  }

  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

function findXvfbRun() {
  if (process.platform !== 'linux' || process.env.DISPLAY) return null;
  try {
    const found = execSync('which xvfb-run', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
      .split(/\r?\n/)[0]
      .trim();
    if (found && fs.existsSync(found)) return found;
  } catch {}
  return null;
}

function runProc(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.stderr.on('data', (d) => (err += d.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve({ out, err });
      else reject(new Error(`${cmd} exited ${code}:\n${(err || out).slice(-2000)}`));
    });
  });
}

/**
 * Renders a headless Blender EEVEE / Cycles Python scene script into an H.264 MP4 clip
 * compatible with OmniFrame's timeline stitcher, cache, and audio mastering pipeline.
 *
 * The Blender Python script receives `--omniframe-config <path-to-json>` after `--`
 * containing: { width, height, fps, duration, totalFrames, frameDir, engine, samples, props }.
 * The script should render PNG frames named `frame_0001.png` .. `frame_NNNN.png` into `frameDir`
 * (or set `scene.render.filepath = os.path.join(cfg['frameDir'], 'frame_')`).
 */
export async function renderBlenderSceneToVideo({
  projectDir,
  sceneFile,
  blendFile = null,
  engine = 'BLENDER_EEVEE_NEXT',
  samples = 16,
  outputPath,
  width = 1080,
  height = 1920,
  fps = 30,
  duration = 3,
  crf = 18,
  preset = 'veryfast',
  props = {},
  onProgress,
}) {
  const blender = findBlenderExecutable();
  if (!blender) {
    throw new Error(
      'Blender executable not found. Install Blender (3.4+ / 4.x+) or set OMNIFRAME_BLENDER to use renderer: "blender".'
    );
  }

  const absScript = path.resolve(projectDir, sceneFile);
  if (!fs.existsSync(absScript)) {
    throw new Error(`Blender scene script not found: ${absScript}`);
  }

  const totalFrames = Math.max(1, Math.round(duration * fps));
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'omniframe-blender-'));
  const frameDir = path.join(workDir, 'frames');
  fs.mkdirSync(frameDir, { recursive: true });

  const cfgPath = path.join(workDir, 'config.json');
  fs.writeFileSync(
    cfgPath,
    JSON.stringify({
      width,
      height,
      fps,
      duration,
      totalFrames,
      frameDir,
      projectDir: path.resolve(projectDir),
      engine,
      samples,
      props,
    }, null, 2)
  );

  try {
    const blenderArgs = ['--background', '--factory-startup'];
    if (blendFile) {
      const absBlend = path.resolve(projectDir, blendFile);
      if (!fs.existsSync(absBlend)) throw new Error(`Blend file not found: ${absBlend}`);
      blenderArgs.push(absBlend);
    }
    blenderArgs.push('--python-exit-code', '1', '--python', absScript, '--', '--omniframe-config', cfgPath);

    // On headless Linux without DISPLAY, wrap Blender with xvfb-run so EEVEE can open an OpenGL context
    const xvfb = findXvfbRun();
    if (xvfb) {
      await runProc(xvfb, ['-a', blender, ...blenderArgs], path.resolve(projectDir));
    } else {
      await runProc(blender, blenderArgs, path.resolve(projectDir));
    }

    // Verify rendered PNG frames exist
    const pngs = fs.readdirSync(frameDir).filter((f) => f.endsWith('.png')).sort();
    if (pngs.length === 0) {
      throw new Error(`Blender script produced 0 PNG frames in ${frameDir}`);
    }

    fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });

    // Encode PNG sequence to H.264 MP4 matching Chromium clips
    await runProc('ffmpeg', [
      '-y',
      '-framerate', String(fps),
      '-pattern_type', 'glob',
      '-i', path.join(frameDir, '*.png'),
      '-c:v', 'libx264',
      '-pix_fmt', 'yuv420p',
      '-crf', String(crf),
      '-preset', preset,
      '-movflags', '+faststart',
      outputPath,
    ], projectDir);

    if (onProgress) {
      onProgress({ frame: totalFrames, totalFrames, sceneFile });
    }

    return { outputPath, totalFrames: pngs.length };
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}
