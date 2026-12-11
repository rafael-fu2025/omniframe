import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function execCapture(cmd, args) {
  return new Promise((resolve, reject) => {
    const proc = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    proc.stdout.on('data', (d) => (out += d.toString()));
    proc.stderr.on('data', (d) => (err += d.toString()));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve(out.trim());
      else reject(new Error(`${cmd} exited ${code}: ${err.slice(-1000)}`));
    });
  });
}

export async function generateContactSheet(videoPath, outputPath, { cols = 4, rows = 2, tileWidth = 360 } = {}) {
  const absVideo = path.resolve(videoPath);
  const absOut = path.resolve(outputPath);
  fs.mkdirSync(path.dirname(absOut), { recursive: true });

  const durationStr = await execCapture('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    absVideo,
  ]);
  const duration = Math.max(0.5, parseFloat(durationStr) || 5);
  const totalTiles = cols * rows;
  const sampleFps = totalTiles / duration;

  const filter = `fps=${sampleFps.toFixed(4)},scale=${tileWidth}:-1,tile=${cols}x${rows}:padding=8:margin=8:color=#111118`;

  await execCapture('ffmpeg', [
    '-y',
    '-i', absVideo,
    '-vf', filter,
    '-frames:v', '1',
    absOut,
  ]);

  return { outputPath: absOut, duration, cols, rows };
}
