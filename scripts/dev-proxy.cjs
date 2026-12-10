const dotenv = require('dotenv');

dotenv.config();

const http = require('node:http');
const https = require('node:https');

const PORT = Number(process.env.DEV_PORT || 5173);
const EXPRESS_TARGET = new URL(process.env.API_TARGET || `http://127.0.0.1:${process.env.PORT || 3000}`);
const NEXT_TARGET = new URL(process.env.NEXT_DEV_TARGET || `http://127.0.0.1:${process.env.NEXT_DEV_PORT || 3001}`);
const VITE_TARGET = new URL(process.env.VITE_DEV_TARGET || `http://127.0.0.1:${process.env.VITE_INTERNAL_PORT || 5174}`);

const EXPRESS = 'express';
const NEXT = 'next';
const VITE = 'vite';

/**
 * Pembagian rute disalin dari deploy/nginx/rekapbaris.conf agar dev satu-port
 * menirukan production: Next.js melayani portal/juri/peserta, API dan aset statis
 * ke Express, dan sisanya dilayani Vite (frontend SPA dengan HMR).
 * Urutan penting: rute paling spesifik lebih dulu.
 */
const nextExactPaths = new Set([
  '/login',
  '/register',
  '/ticketing',
  '/peserta',
  '/api/auth/me',
  '/api/auth/register',
  '/api/auth/login',
  '/api/auth/logout',
  '/api/auth/forgot-password',
  '/api/auth/reset-password',
  '/api/auth/google',
  '/api/auth/google/callback',
]);

const nextPrefixes = [
  '/e-voting',
  '/e-ticketing',
  '/peserta/',
  '/_next/',
  '/api/auth/',
  '/api/participant/',
];

const expressPrefixes = ['/api/', '/socket.io/', '/uploads/', '/private-uploads/'];

function normalizePath(url) {
  const index = url.indexOf('?');
  const path = index === -1 ? url : url.slice(0, index);
  return path || '/';
}

function targetFor(url) {
  const path = normalizePath(url);
  if (nextExactPaths.has(path)) return NEXT_TARGET;
  if (nextPrefixes.some((prefix) => path.startsWith(prefix))) return NEXT_TARGET;
  if (expressPrefixes.some((prefix) => path.startsWith(prefix))) return EXPRESS_TARGET;
  return VITE_TARGET;
}

function nameForTarget(target) {
  if (target === NEXT_TARGET) return NEXT;
  if (target === EXPRESS_TARGET) return EXPRESS;
  return VITE;
}

const agent = new http.Agent({ keepAlive: true, maxSockets: 64 });

function buildHeaders(req, label) {
  // Host asli dipertahankan seperti nginx (proxy_set_header Host $host) agar
  // NextAuth, Vite HMR, dan tautan absolut otomatis memakai port tunggal.
  return {
    ...req.headers,
    'x-forwarded-host': req.headers.host,
    'x-forwarded-port': String(PORT),
    'x-forwarded-proto': 'http',
    'x-dev-route': label,
  };
}

function createProxyRequest(req, res) {
  const target = targetFor(req.url);
  const label = nameForTarget(target);
  const transport = target.protocol === 'https:' ? https : http;

  const proxyReq = transport.request(
    {
      protocol: target.protocol,
      hostname: target.hostname,
      port: target.port || (target.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: req.url,
      headers: buildHeaders(req, label),
      agent,
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode || 502, proxyRes.headers);
      proxyRes.pipe(res);
    },
  );

  proxyReq.on('error', (error) => {
    if (res.headersSent) {
      res.destroy(error);
      return;
    }
    const hint = {
      [NEXT]: 'Next.js (npm run dev:next, port 3001)',
      [EXPRESS]: 'Express (port 3000)',
      [VITE]: 'Vite (port 5174)',
    }[label];
    res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`Service ${hint} belum siap atau tidak berjalan.\n${error.message}\n`);
  });

  req.pipe(proxyReq);
}

const server = http.createServer(createProxyRequest);

server.on('upgrade', (req, socket, head) => {
  const target = targetFor(req.url);
  const label = nameForTarget(target);
  const transport = target.protocol === 'https:' ? https : http;
  const proxyReq = transport.request({
    protocol: target.protocol,
    hostname: target.hostname,
    port: target.port || (target.protocol === 'https:' ? 443 : 80),
    method: req.method,
    path: req.url,
    headers: buildHeaders(req, label),
    agent,
  });

  proxyReq.on('upgrade', (proxyRes, proxySocket, proxyHead) => {
    const headerLines = Object.entries(proxyRes.headers)
      .map(([key, value]) => `${key}: ${value}`)
      .join('\r\n');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\n${headerLines}\r\n\r\n`);
    if (proxyHead && proxyHead.length) proxySocket.unshift(proxyHead);
    if (head && head.length) proxySocket.unshift(head);
    proxySocket.pipe(socket).pipe(proxySocket);
  });

  proxyReq.on('error', () => socket.destroy());
  socket.on('error', () => proxyReq.destroy());
  proxyReq.end();
});

server.listen(PORT, () => {
  console.log(`[dev-proxy] Pintu tunggal siap: http://localhost:${PORT}`);
  console.log(`[dev-proxy]   Next.js (peserta/juri/login)    -> ${NEXT_TARGET.origin}`);
  console.log(`[dev-proxy]   Express (API/Socket.IO/uploads) -> ${EXPRESS_TARGET.origin}`);
  console.log(`[dev-proxy]   Vite (frontend SPA + HMR)       -> ${VITE_TARGET.origin}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
  });
}
