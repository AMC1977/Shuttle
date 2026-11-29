// A small server for public/ that can make files go wrong.
// Rules match the start of a path (no leading slash), e.g. 'models/shuttle.glb':
//   missing  - 404
//   hang     - never answers
//   stall    - sends half the file, then stops
//   drop     - closes the connection
//   slow:MS  - waits MS before answering
// index.html gets one extra line so tests can read the page's state
// (window.__TEST__). The file in public/ is never changed.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm',
  '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.json': 'application/json' };

export function startServer({ rules = {}, test = {}, film } = {}) {
  const open = new Set();
  const requests = [];
  const server = http.createServer((req, res) => {
    let p = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '');
    if (p === '') p = 'index.html';
    requests.push(p);
    const rule = Object.keys(rules).find((k) => p.startsWith(k));
    const mode = rule ? String(rules[rule]) : '';
    if (mode === 'missing') { res.statusCode = 404; return res.end('missing'); }
    if (mode === 'hang') return;
    if (mode === 'drop') return req.socket.destroy();
    const file = path.join(root, p);
    if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
    const send = () => fs.readFile(file, (err, data) => {
      if (err) { res.statusCode = 404; return res.end('not found'); }
      if (p === 'index.html') {
        let html = data.toString('utf8');
        html = html.replace('<head>', `<head>\n<script>window.__TEST__ = ${JSON.stringify(test)};</script>`);
        if (film !== undefined) html = html.replace(/var FILM = [^;]*;/, `var FILM = ${JSON.stringify(film)};`);
        data = Buffer.from(html);
      }
      res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'no-store');
      if (mode === 'stall') {
        res.setHeader('Content-Length', data.length);
        res.write(data.subarray(0, data.length >> 1));
        return;
      }
      res.end(data);
    });
    if (mode.startsWith('slow:')) setTimeout(send, +mode.slice(5)); else send();
  });
  server.on('connection', (s) => { open.add(s); s.on('close', () => open.delete(s)); });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${server.address().port}/`;
    resolve({ url, requests, close: () => new Promise((r) => { for (const s of open) s.destroy(); server.close(() => r()); }) });
  }));
}
