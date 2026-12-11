import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENGINE_ROOT = path.resolve(__dirname, '..', '..');

export const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.mp4': 'video/mp4',
  '.glsl': 'text/plain; charset=utf-8',
};

function safeResolve(baseDir, reqPath) {
  const clean = decodeURIComponent(reqPath.split('?')[0]);
  const full = path.resolve(baseDir, '.' + clean);
  if (!full.startsWith(baseDir)) return null;
  return full;
}

export function resolveVirtualAsset(projectDir, urlPath) {
  const absProjectDir = path.resolve(projectDir);
  const cleanPath = (urlPath || '/').split('?')[0];
  let filePath = null;

  if (cleanPath.startsWith('/@omniframe/three/')) {
    const rel = cleanPath.slice('/@omniframe/three/'.length);
    filePath = safeResolve(path.join(ENGINE_ROOT, 'node_modules', 'three'), '/' + rel);
  } else if (cleanPath.startsWith('/@omniframe/')) {
    const rel = cleanPath.slice('/@omniframe/'.length);
    filePath = safeResolve(path.join(ENGINE_ROOT, 'src'), '/' + rel);
  } else {
    filePath = safeResolve(absProjectDir, cleanPath);
  }

  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return null;
  }

  const ext = path.extname(filePath).toLowerCase();
  return {
    filePath,
    contentType: MIME_TYPES[ext] || 'application/octet-stream',
  };
}

export async function startAssetServer(projectDir) {
  const server = http.createServer((req, res) => {
    const resolved = resolveVirtualAsset(projectDir, req.url || '/');
    if (!resolved) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end(`Not found: ${req.url}`);
      return;
    }

    res.writeHead(200, {
      'Content-Type': resolved.contentType,
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    fs.createReadStream(resolved.filePath).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
