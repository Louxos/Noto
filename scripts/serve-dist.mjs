// Serveur statique minimal pour le build de production (dist/).
// Aucune dépendance, pas de liste d'hôtes : il sert simplement le dossier dist,
// avec fallback sur index.html pour les routes SPA. Port 1420 par défaut.
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve } from 'node:path';

const root = resolve('dist');
const port = Number(process.env.PORT ?? 1420);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://localhost:${port}`);
    let pathname = decodeURIComponent(url.pathname);
    if (pathname.endsWith('/')) pathname += 'index.html';
    const filePath = normalize(join(root, pathname));
    if (!filePath.startsWith(root)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('Forbidden');
      return;
    }
    let info;
    try {
      info = await stat(filePath);
    } catch {
      info = null;
    }
    // Un dossier (ou une route inexistante) renvoie l’application (fallback SPA).
    const fileToServe = info?.isDirectory() ? join(root, 'index.html') : filePath;
    try {
      info = await stat(fileToServe);
    } catch {
      info = null;
    }
    if (!info) {
      const fallback = join(root, 'index.html');
      const data = await readFile(fallback);
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' });
      res.end(data);
      return;
    }
    const data = await readFile(fileToServe);
    res.writeHead(200, {
      'Content-Type': MIME[extname(fileToServe).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end(`Serveur statique : ${String(error)}`);
  }
});

server.listen(port, '0.0.0.0', () => {
  console.log(`Serveur statique Noto : http://0.0.0.0:${port}/ (dist)`);
});
