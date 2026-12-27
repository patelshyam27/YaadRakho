let cachedApp = null;
let bootError = null;

export default async function handler(req, res) {
  if (!cachedApp && !bootError) {
    try {
      const mod = await import('./_app.mjs');
      cachedApp = mod.default || mod.app;
      if (typeof cachedApp !== 'function') {
        throw new Error('Express app export is missing from api/_app.mjs.');
      }
    } catch (err) {
      bootError = err;
      console.error('Vercel API boot failure:', err);
    }
  }

  if (bootError) {
    const errObj = bootError instanceof Error ? bootError : new Error(String(bootError));
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(
      JSON.stringify({
        ok: false,
        error: 'API initialization failed.',
        detail: errObj.message,
        code: 'code' in errObj ? errObj.code : undefined,
      }),
    );
    return;
  }

  await new Promise((resolve, reject) => {
    const done = () => {
      res.removeListener('finish', done);
      res.removeListener('close', done);
      resolve();
    };
    res.once('finish', done);
    res.once('close', done);
    try {
      cachedApp(req, res, (err) => {
        if (err) reject(err);
        else resolve();
      });
    } catch (err) {
      reject(err);
    }
  }).catch((err) => {
    console.error('Unhandled API request error:', err);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(
        JSON.stringify({
          ok: false,
          error: 'Internal server error.',
          detail: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  });
}
