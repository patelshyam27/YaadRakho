import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import app from './src/server/app.ts';
import { processDueReminders, startTelegramPollingLoop } from './src/server/telegram.ts';
import { processScheduledExpenseReports } from './src/server/expense-engine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const isProd = process.env['NODE_ENV'] === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`YaadRakho server listening on http://0.0.0.0:${port}`);
  });

  // Start Telegram automatic polling loop (safely idles when token is unset or webhook is active).
  startTelegramPollingLoop();

  // Start server-side reminder & scheduled expense report scheduler every 15 seconds.
  const runScheduledTicks = () => {
    void processDueReminders().catch((err) => {
      console.warn('[scheduler] processDueReminders skipped:', err instanceof Error ? err.message : err);
    });
    void processScheduledExpenseReports().catch((err) => {
      console.warn('[scheduler] processScheduledExpenseReports skipped:', err instanceof Error ? err.message : err);
    });
  };
  setTimeout(() => {
    runScheduledTicks();
    setInterval(runScheduledTicks, 15_000);
  }, 10_000);
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
