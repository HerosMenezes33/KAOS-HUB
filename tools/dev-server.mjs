// KAOS HUB — Local Evaluation Gallery & Real Auth Dev Server
// Serves D:\Projetos\KAOS-HUB on http://localhost:4188 with live /api/auth/* proxy.
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { publicEntries } from './build-public.mjs';
import { handleAuthRequest } from '../api/auth.mjs';
import handleEcosystemRequest from '../api/ecosystem.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 4188);
const HOST = process.env.HOST || '127.0.0.1';

// Load local .env.local without overwriting existing process.env
const envPath = path.join(ROOT, '.env.local');
if (fs.existsSync(envPath)) {
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!m) continue;
    const key = m[1];
    if (process.env[key] === undefined) {
      process.env[key] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function safeResolve(urlPath) {
  let clean = decodeURIComponent(urlPath.split('?')[0]);
  if (clean === '/') clean = '/index.html';
  else if (clean === '/access-v3' || clean === '/access-v3/') clean = '/access-v3/index.html';
  else if (/^\/(workspace|admin|media|projects)(\/|$)/.test(clean)) clean = '/workspace/index.html';
  const full = path.resolve(ROOT, '.' + clean);
  const relative = path.relative(ROOT, full);
  const segments = relative.split(path.sep);
  if (!publicEntries.includes(segments[0]) || segments.some((segment) => segment.startsWith('.'))) return null;
  if (fs.existsSync(full) && path.relative(ROOT, fs.realpathSync(full)) !== relative) return null;
  return full;
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://localhost:${PORT}`);
    if (url.pathname.startsWith('/api/auth')) {
      return await handleAuthRequest(req, res, url.pathname);
    }
    if (url.pathname.startsWith('/api/ecosystem')) {
      return await handleEcosystemRequest(req, res);
    }

    const filePath = safeResolve(url.pathname);
    if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const data = fs.readFileSync(filePath);
    res.writeHead(200, {
      'Content-Type': mime,
      'Cache-Control': ext === '.woff2' ? 'public, max-age=86400' : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    });
    res.end(data);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Internal Server Error');
  }
});

server.listen(PORT, HOST, () => {
  console.log(`KAOS HUB V3 Evaluation Server running at http://localhost:${PORT}/`);
  console.log(`  Gallery:   http://localhost:${PORT}/access-v3/gallery.html`);
  console.log(`  Full Page: http://localhost:${PORT}/access-v3/index.html?v=v01`);
  console.log(`  Auth API:  http://localhost:${PORT}/api/auth/status`);
});
