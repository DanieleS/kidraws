/**
 * Un server statico che si comporta come Cloudflare Pages dove conta per il
 * service worker: `/index.html` non risponde, ma rimanda a `/` con un 308
 * (e `/qualcosa.html` a `/qualcosa`). http-server non lo fa, e cosi' i test
 * offline passavano mentre l'app installata sull'iPad offline non partiva.
 *
 * uso: PORT=8124 node tools/serve-pages.mjs
 * poi: PORT=8124 node tools/verify-offline.mjs
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const PORT = Number(process.env.PORT || 8124);
const ROOT = process.env.ROOT || '.';
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.mp3': 'audio/mpeg',
};

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  let path = decodeURIComponent(url.pathname);

  // le "pretty URL" di Cloudflare Pages
  if (path.endsWith('/index.html') || path.endsWith('.html')) {
    const dest = path.endsWith('/index.html') ? path.slice(0, -'index.html'.length) : path.slice(0, -5);
    res.writeHead(308, { Location: dest + url.search });
    return res.end();
  }
  if (path.endsWith('/')) path += 'index.html';
  else if (!extname(path)) path += '.html';

  const file = join(ROOT, normalize(path).replace(/^(\.\.[/\\])+/, ''));
  try {
    const s = await stat(file);
    const body = await readFile(file);
    const headers = {
      'Content-Type': TYPES[extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
      'Accept-Ranges': 'bytes',
      'Last-Modified': s.mtime.toUTCString(),
    };
    const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
    if (range) {
      const start = range[1] ? Number(range[1]) : 0;
      const end = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${body.length}` });
      return res.end(body.subarray(start, end + 1));
    }
    res.writeHead(200, headers);
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('404');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Cloudflare-like su http://127.0.0.1:${PORT}/`));
