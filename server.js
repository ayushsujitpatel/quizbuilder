// Local & preview full-stack Node.js server mirroring Vercel production deployment.
// Serves static frontend (index.html, assets/) and mounts serverless API routes (/api/config, /api/generate).

require('dotenv').config();

const http = require('http');
const fs = require('fs');
const path = require('path');

const configHandler = require('./api/config');
const generateHandler = require('./api/generate');

const ROOT_DIR = __dirname;
const ASSETS_DIR = path.resolve(ROOT_DIR, 'assets');
const MAX_BODY_BYTES = 1024 * 1024; // 1 MB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
};

function readRequestBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Request body too large.'), { statusCode: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve(undefined);
      const contentType = String(req.headers['content-type'] || '').toLowerCase();
      if (contentType.includes('application/json')) {
        try {
          return resolve(JSON.parse(raw));
        } catch {
          // Pass raw string so handlers can return their own 400 error
          return resolve(raw);
        }
      }
      return resolve(raw);
    });
    req.on('error', reject);
  });
}

function createVercelRes(res) {
  let statusCode = 200;
  const wrapped = {
    setHeader: (name, value) => res.setHeader(name, value),
    getHeader: (name) => res.getHeader(name),
    status(code) {
      statusCode = code;
      return wrapped;
    },
    json(payload) {
      if (!res.headersSent) {
        res.statusCode = statusCode;
        res.setHeader('content-type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(payload));
      return wrapped;
    },
    send(payload) {
      if (!res.headersSent) {
        res.statusCode = statusCode;
      }
      if (typeof payload === 'object' && payload !== null && !Buffer.isBuffer(payload)) {
        if (!res.getHeader('content-type')) {
          res.setHeader('content-type', 'application/json; charset=utf-8');
        }
        res.end(JSON.stringify(payload));
      } else {
        res.end(payload ?? '');
      }
      return wrapped;
    },
  };
  return wrapped;
}

function serveFile(res, filePath, method) {
  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      res.statusCode = 404;
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.end('Not Found');
      return;
    }
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    res.statusCode = 200;
    res.setHeader('content-type', contentType);
    res.setHeader('content-length', stat.size);
    if (method === 'HEAD') {
      res.end();
      return;
    }
    const stream = fs.createReadStream(filePath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.end('Internal Server Error');
      }
    });
    stream.pipe(res);
  });
}

function createServer() {
  return http.createServer(async (req, res) => {
    let pathname = '/';
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      pathname = decodeURIComponent(parsed.pathname);
    } catch {
      res.statusCode = 400;
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.end('Bad Request');
      return;
    }

    // Mount Vercel serverless API routes
    if (pathname === '/api/config' || pathname === '/api/generate') {
      const vRes = createVercelRes(res);
      try {
        if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH') {
          req.body = await readRequestBody(req);
        }
        const handler = pathname === '/api/config' ? configHandler : generateHandler;
        await handler(req, vRes);
      } catch (err) {
        const status = err && Number.isInteger(err.statusCode) ? err.statusCode : 500;
        if (!res.headersSent) {
          vRes.status(status).json({ error: String(err?.message || 'Internal server error.') });
        }
      }
      return;
    }

    if (pathname.startsWith('/api/')) {
      const vRes = createVercelRes(res);
      vRes.status(404).json({ error: 'API route not found.' });
      return;
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.statusCode = 405;
      res.setHeader('content-type', 'text/plain; charset=utf-8');
      res.end('Method Not Allowed');
      return;
    }

    // Static frontend entry
    if (pathname === '/' || pathname === '/index.html') {
      serveFile(res, path.join(ROOT_DIR, 'index.html'), req.method);
      return;
    }

    // Static assets under /assets/* with strict path containment
    if (pathname.startsWith('/assets/')) {
      const relative = pathname.slice('/assets/'.length);
      const resolved = path.resolve(ASSETS_DIR, relative);
      if (resolved === ASSETS_DIR || !resolved.startsWith(ASSETS_DIR + path.sep)) {
        res.statusCode = 403;
        res.setHeader('content-type', 'text/plain; charset=utf-8');
        res.end('Forbidden');
        return;
      }
      serveFile(res, resolved, req.method);
      return;
    }

    res.statusCode = 404;
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    res.end('Not Found');
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  const host = process.env.HOST || '0.0.0.0';
  const server = createServer();
  server.listen(port, host, () => {
    console.log(`Quiz Builder server listening on http://${host}:${port}`);
  });
}

module.exports = { createServer };
