import fs from 'node:fs';
import path from 'node:path';
import { renderProject } from '../src/engine/timeline.mjs';
import { generateContactSheet } from '../src/engine/inspect.mjs';

const outVideo = path.resolve('out/demo-preview.mp4');
const outSheet = path.resolve('out/demo-contact-sheet.png');

console.log('Running OmniFrame end-to-end multi-renderer smoke test...');

const res = await renderProject('templates/multi-style-demo/project.json', {
  output: outVideo,
  format: '9:16-preview', // 540x960 for fast CI/local verification
  fps: 15,
  onSceneStart: ({ index, total, scene }) => {
    console.log(`  [${index + 1}/${total}] Rendering ${scene.file} (${scene.duration}s)...`);
  },
});

if (!fs.existsSync(res.outputPath) || fs.statSync(res.outputPath).size < 10_000) {
  throw new Error(`Rendered video missing or too small: ${res.outputPath}`);
}

const sheet = await generateContactSheet(res.outputPath, outSheet, { cols: 4, rows: 2, tileWidth: 270 });
if (!fs.existsSync(sheet.outputPath) || fs.statSync(sheet.outputPath).size < 5_000) {
  throw new Error(`Contact sheet missing or too small: ${sheet.outputPath}`);
}

console.log(`PASS: Rendered ${(fs.statSync(res.outputPath).size / 1024).toFixed(1)} KB MP4 -> ${res.outputPath}`);
console.log(`PASS: Generated contact sheet -> ${sheet.outputPath}`);
