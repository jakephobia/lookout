/* LOOKOUT - server statico locale senza dipendenze.
 * Serve i file di questa cartella (dist) e apre il browser su http://localhost:5187.
 * Se la porta 5187 e occupata, prova automaticamente la successiva.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = __dirname;
const HOST = '127.0.0.1';
const BASE_PORT = Number(process.env.PORT) || 5187;
const MAX_TRIES = 20;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
};

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      const child = spawn('cmd', ['/c', 'start', '', url], {
        detached: true,
        stdio: 'ignore',
      });
      child.unref();
    } else {
      const cmd = process.platform === 'darwin' ? 'open' : 'xdg-open';
      const child = spawn(cmd, [url], { detached: true, stdio: 'ignore' });
      child.unref();
    }
  } catch {
    // Se non riesce ad aprire il browser, stampa comunque l'URL.
  }
}

function sendFile(res, filePath) {
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
}

function createServer() {
  return http.createServer((req, res) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Metodo non consentito');
      return;
    }

    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, `http://${HOST}`).pathname);
    } catch {
      res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Richiesta non valida');
      return;
    }

    if (pathname === '/') pathname = '/index.html';
    const filePath = path.normalize(path.join(ROOT, pathname));
    if (filePath !== ROOT && !filePath.startsWith(ROOT + path.sep)) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Accesso negato');
      return;
    }

    fs.stat(filePath, (err, stat) => {
      if (!err && stat.isFile()) {
        if (req.method === 'HEAD') {
          res.writeHead(200, {
            'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
            'Cache-Control': 'no-cache',
          });
          res.end();
          return;
        }
        sendFile(res, filePath);
        return;
      }

      // Fallback alla home per percorsi senza estensione (SPA)
      if (!path.extname(pathname)) {
        sendFile(res, path.join(ROOT, 'index.html'));
        return;
      }

      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('File non trovato');
    });
  });
}

function listen(port, attempt) {
  if (attempt > MAX_TRIES) {
    console.error('Nessuna porta libera trovata tra ' + BASE_PORT + ' e ' + (BASE_PORT + MAX_TRIES) + '.');
    process.exit(1);
  }
  const server = createServer();
  server.once('error', error => {
    if (error && error.code === 'EADDRINUSE') {
      listen(port + 1, attempt + 1);
      return;
    }
    console.error('Errore server: ' + (error && error.message ? error.message : error));
    process.exit(1);
  });
  server.listen(port, HOST, () => {
    const url = 'http://localhost:' + port + '/';
    console.log('');
    console.log('  LOOKOUT avviato su ' + url);
    console.log('  Lascia questa finestra aperta mentre usi l\'app.');
    console.log('  Per fermare il server: CTRL+C oppure chiudi la finestra.');
    console.log('');
    if (process.env.LOOKOUT_NO_BROWSER !== '1') {
      openBrowser(url);
    }
  });
}

listen(BASE_PORT, 0);
