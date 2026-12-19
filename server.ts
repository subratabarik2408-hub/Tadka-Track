import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { extractBillDraft, extractSalesDraft, summarizeBriefForOwner } from './server/geminiExtractor.ts';
import { APP_LIMITS } from './src/shared/config.ts';
import type { DailyBrief } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function logEvent(
  severity: 'INFO' | 'WARNING' | 'ERROR',
  message: string,
  fields: Record<string, unknown> = {}
) {
  const entry = {
    severity,
    message,
    service: 'tadkatrack',
    timestamp: new Date().toISOString(),
    ...fields,
  };
  if (severity === 'ERROR') {
    console.error(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '10mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'tadkatrack',
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/extract/sales', async (req, res) => {
    const startedAt = Date.now();
    try {
      const { text, audioBase64, mimeType, menuCatalog, todayIso } = req.body ?? {};

      if (!text && !audioBase64) {
        return res.status(400).json({ error: 'Provide either a sales text update or an audio recording.' });
      }
      if (typeof text === 'string' && text.length > APP_LIMITS.maxRawInputLength * 2) {
        return res.status(400).json({ error: 'Sales update text is too long.' });
      }
      if (typeof audioBase64 === 'string' && Buffer.byteLength(audioBase64, 'base64') > APP_LIMITS.maxAudioBytes) {
        return res.status(400).json({ error: 'Audio clip exceeds 4 MB limit.' });
      }

      const draft = await extractSalesDraft({
        text: typeof text === 'string' ? text : undefined,
        audioBase64: typeof audioBase64 === 'string' ? audioBase64 : undefined,
        mimeType: typeof mimeType === 'string' ? mimeType : undefined,
        menuCatalog: Array.isArray(menuCatalog) ? menuCatalog : [],
        todayIso: typeof todayIso === 'string' ? todayIso : new Date().toISOString().slice(0, 10),
      });

      logEvent('INFO', 'Sales draft extracted', {
        endpoint: '/api/extract/sales',
        inputMode: audioBase64 ? 'voice' : 'text',
        itemCount: draft.items.length,
        needsClarification: draft.needsClarification,
        latencyMs: Date.now() - startedAt,
      });

      return res.json(draft);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to extract sales update.';
      logEvent('ERROR', 'Sales extraction failed', {
        endpoint: '/api/extract/sales',
        error: message,
        latencyMs: Date.now() - startedAt,
      });
      return res.status(502).json({ error: message });
    }
  });

  app.post('/api/extract/bill', async (req, res) => {
    const startedAt = Date.now();
    try {
      const { imageBase64, mimeType, ingredientCatalog, todayIso } = req.body ?? {};

      if (!imageBase64 || typeof imageBase64 !== 'string') {
        return res.status(400).json({ error: 'Bill image payload is required.' });
      }
      if (!mimeType || typeof mimeType !== 'string' || !mimeType.startsWith('image/')) {
        return res.status(400).json({ error: 'Only image MIME types (JPEG/PNG/WEBP) are supported.' });
      }
      if (Buffer.byteLength(imageBase64, 'base64') > APP_LIMITS.maxImageBytes) {
        return res.status(400).json({ error: 'Bill image exceeds 6 MB limit.' });
      }

      const draft = await extractBillDraft({
        imageBase64,
        mimeType,
        ingredientCatalog: Array.isArray(ingredientCatalog) ? ingredientCatalog : [],
        todayIso: typeof todayIso === 'string' ? todayIso : new Date().toISOString().slice(0, 10),
      });

      logEvent('INFO', 'Supplier bill draft extracted', {
        endpoint: '/api/extract/bill',
        itemCount: draft.items.length,
        needsClarification: draft.needsClarification,
        latencyMs: Date.now() - startedAt,
      });

      return res.json(draft);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to extract bill items.';
      logEvent('ERROR', 'Bill extraction failed', {
        endpoint: '/api/extract/bill',
        error: message,
        latencyMs: Date.now() - startedAt,
      });
      return res.status(502).json({ error: message });
    }
  });

  app.post('/api/brief/summarize', async (req, res) => {
    const startedAt = Date.now();
    try {
      const { brief, language } = req.body ?? {};
      if (!brief || typeof brief !== 'object') {
        return res.status(400).json({ error: 'Computed DailyBrief payload is required.' });
      }
      const summary = await summarizeBriefForOwner(
        brief as DailyBrief,
        language === 'hinglish' ? 'hinglish' : 'english'
      );
      logEvent('INFO', 'Brief summary generated', {
        endpoint: '/api/brief/summarize',
        language: language === 'hinglish' ? 'hinglish' : 'english',
        latencyMs: Date.now() - startedAt,
      });
      return res.json({ summary });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to summarize daily brief.';
      logEvent('ERROR', 'Brief summary failed', {
        endpoint: '/api/brief/summarize',
        error: message,
        latencyMs: Date.now() - startedAt,
      });
      return res.status(502).json({ error: message });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TadkaTrack server running on http://0.0.0.0:${PORT} (${isProd ? 'production' : 'development'})`);
  });
}

startServer();
