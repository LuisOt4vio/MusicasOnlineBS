const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const PORT = process.env.PORT || 8080;
const CACHE_TTL_MS = 5 * 60 * 1000;
const apiCache = new Map();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

function fetchRemoteJson(targetUrl) {
  const cached = apiCache.get(targetUrl);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return Promise.resolve(cached.data);
  }

  return new Promise((resolve, reject) => {
    const req = https.get(
      targetUrl,
      {
        headers: {
          'User-Agent': 'OnMusic/2.0 (Node.js)',
          Accept: 'application/json'
        },
        timeout: 10000
      },
      (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          fetchRemoteJson(res.headers.location).then(resolve, reject);
          return;
        }
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          if (res.statusCode < 200 || res.statusCode >= 300) {
            return reject(new Error(`Upstream HTTP ${res.statusCode}`));
          }
          try {
            const parsed = JSON.parse(body);
            apiCache.set(targetUrl, { ts: Date.now(), data: parsed });
            resolve(parsed);
          } catch (err) {
            reject(err);
          }
        });
      }
    );

    req.on('timeout', () => {
      req.destroy(new Error('Upstream timeout'));
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'public, max-age=120'
  });
  res.end(body);
}

async function handleApi(reqUrl, res) {
  try {
    if (reqUrl.startsWith('/api/deezer/')) {
      const upstreamPath = reqUrl.slice('/api/deezer'.length);
      const target = `https://api.deezer.com${upstreamPath}`;
      const data = await fetchRemoteJson(target);
      return sendJson(res, 200, data);
    }

    if (reqUrl.startsWith('/api/audius/')) {
      const upstreamPath = reqUrl.slice('/api/audius'.length);
      const sep = upstreamPath.includes('?') ? '&' : '?';
      const target = `https://api.audius.co/v1${upstreamPath}${sep}app_name=OnMusic`;
      const data = await fetchRemoteJson(target);
      return sendJson(res, 200, data);
    }

    sendJson(res, 404, { error: 'Endpoint não encontrado' });
  } catch (err) {
    sendJson(res, 502, { error: 'Falha ao consultar API musical', details: err.message });
  }
}

function serveStatic(urlPath, res) {
  let cleanPath = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  let filePath = path.resolve(ROOT, cleanPath);

  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.writeHead(404);
      return res.end('Not found');
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME[ext] || 'application/octet-stream';
    res.writeHead(200, {
      'Content-Length': stat.size,
      'Content-Type': contentType,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

http
  .createServer((req, res) => {
    const rawUrl = req.url || '/';
    const urlPath = decodeURIComponent(rawUrl.split('?')[0]);

    if (urlPath.startsWith('/api/')) {
      return handleApi(rawUrl, res);
    }

    serveStatic(urlPath, res);
  })
  .listen(PORT, '127.0.0.1', () => {
    console.log(`OnMusic API + Static Server running at http://localhost:${PORT}`);
  });
