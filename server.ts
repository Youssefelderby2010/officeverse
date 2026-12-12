import 'dotenv/config';
import crypto from 'crypto';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { handleApiRequest } from './backend/router';
import { createNodeSqliteDb } from './backend/sqlite-node';

const PORT = 3000;
const SESSION_SECRET = process.env.SESSION_SECRET && process.env.SESSION_SECRET !== 'REPLACE_WITH_RANDOM_32_BYTE_SECRET'
  ? process.env.SESSION_SECRET
  : crypto.randomBytes(32).toString('hex');

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  const { db } = createNodeSqliteDb(process.env.DATABASE_PATH);

  // Express adapter forwarding /api/* to the portable Web Request/Response router
  app.use('/api', express.raw({ type: '*/*', limit: '4mb' }), async (req, res) => {
    try {
      const protocol = req.protocol || 'http';
      const host = req.get('host') || `localhost:${PORT}`;
      const fullUrl = `${protocol}://${host}${req.originalUrl}`;

      const headers = new Headers();
      for (const [k, v] of Object.entries(req.headers)) {
        if (typeof v === 'string') headers.set(k, v);
        else if (Array.isArray(v)) headers.set(k, v.join(', '));
      }

      const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
      const bodyBuffer = hasBody && Buffer.isBuffer(req.body) ? req.body : undefined;

      const webReq = new Request(fullUrl, {
        method: req.method,
        headers,
        body: bodyBuffer && bodyBuffer.length > 0 ? new Uint8Array(bodyBuffer) : undefined,
      });

      const webRes = await handleApiRequest(webReq, {
        db,
        geminiApiKey: process.env.GEMINI_API_KEY,
        sessionSecret: SESSION_SECRET,
        clientIp: req.ip || '127.0.0.1',
        userAgent: req.get('user-agent') || '',
      });

      res.status(webRes.status);
      webRes.headers.forEach((value, key) => {
        res.setHeader(key, value);
      });
      const text = await webRes.text();
      res.send(text);
    } catch (err) {
      console.error('Express bridge error:', err);
      res.status(500).json({ error: 'Server error' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`OFFICEVERSE running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
