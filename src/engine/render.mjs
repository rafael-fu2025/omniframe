import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { resolveVirtualAsset } from './server.mjs';

const VIRTUAL_ORIGIN = 'https://omniframe.local';

export async function renderSceneToVideo({
  browser,
  projectDir,
  sceneFile,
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
  fs.mkdirSync(path.dirname(path.resolve(outputPath)), { recursive: true });
  const totalFrames = Math.max(1, Math.round(duration * fps));

  const context = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });

  // Serve project scenes, runtime, adapters, and local Three.js directly in-memory
  // without opening loopback ports or hitting corporate/container localhost policies.
  await context.route(`${VIRTUAL_ORIGIN}/**`, async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/favicon.ico") { await route.fulfill({ status: 204 }); return; }
    const resolved = resolveVirtualAsset(projectDir, url.pathname);
    if (!resolved) {
      await route.fulfill({ status: 404, contentType: 'text/plain', body: `Not found: ${url.pathname}` });
      return;
    }
    let body = fs.readFileSync(resolved.filePath);
    if (url.pathname.startsWith('/@omniframe/three/examples/jsm/') && url.pathname.endsWith('.js')) {
      body = Buffer.from(
        body.toString('utf8').replace(/from\s+['"]three['"]/g, "from '/@omniframe/three/build/three.module.js'"),
        'utf8'
      );
    }
    await route.fulfill({
      status: 200,
      contentType: resolved.contentType,
      body,
    });
  });

  const page = await context.newPage();

  const consoleErrors = [];
  page.on('pageerror', (err) => consoleErrors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  const query = new URLSearchParams({
    w: String(width),
    h: String(height),
    fps: String(fps),
    duration: String(duration),
    props: JSON.stringify(props),
  });

  const targetUrl = `${VIRTUAL_ORIGIN}/${sceneFile.replace(/^\/+/, '')}?${query.toString()}`;
  await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

  await page.waitForFunction(
    () => Boolean(window.__OMNIFRAME__ && window.__OMNIFRAME__.ready),
    { timeout: 15000 }
  );

  // Spawn FFmpeg accepting raw PNG stream on stdin
  const ffmpegArgs = [
    '-y',
    '-f', 'image2pipe',
    '-vcodec', 'png',
    '-framerate', String(fps),
    '-i', '-',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', String(crf),
    '-preset', preset,
    '-movflags', '+faststart',
    outputPath,
  ];

  const ffmpeg = spawn('ffmpeg', ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
  let ffmpegStderr = '';
  ffmpeg.stderr.on('data', (chunk) => {
    ffmpegStderr += chunk.toString();
  });

  const ffmpegDone = new Promise((resolve, reject) => {
    ffmpeg.on('error', reject);
    ffmpeg.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg exited with code ${code}:\n${ffmpegStderr.slice(-1500)}`));
    });
  });

  try {
    for (let frame = 0; frame < totalFrames; frame++) {
      await page.evaluate(async (f) => {
        await window.__OMNIFRAME__.seek(f);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }, frame);

      const pngBuffer = await page.screenshot({ type: 'png', animations: 'allow' });
      const canContinue = ffmpeg.stdin.write(pngBuffer);
      if (!canContinue) {
        await new Promise((r) => ffmpeg.stdin.once('drain', r));
      }

      if (onProgress && (frame % Math.max(1, Math.floor(totalFrames / 10)) === 0 || frame === totalFrames - 1)) {
        onProgress({ frame: frame + 1, totalFrames, sceneFile });
      }
    }
  } finally {
    ffmpeg.stdin.end();
    await context.close();
  }

  await ffmpegDone;

  if (consoleErrors.length > 0) {
    console.warn(`[omniframe] Warnings/errors in ${sceneFile}:\n  - ${consoleErrors.join('\n  - ')}`);
  }

  return { outputPath, totalFrames, fps, width, height };
}
