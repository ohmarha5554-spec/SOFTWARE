let vercelWaitUntil = null;
try {
  ({ waitUntil: vercelWaitUntil } = require('@vercel/functions'));
} catch {
  // Optional outside Vercel serverless runtime
}

/**
 * Keep asynchronous work alive after an HTTP response finishes on Vercel Serverless,
 * while logging any background failure safely without crashing the process.
 */
function runInBackground(promise, label = 'background task') {
  const safePromise = Promise.resolve(promise).catch((err) => {
    console.error(`[background] ${label} failed:`, err && err.message ? err.message : err);
  });

  if (typeof vercelWaitUntil === 'function') {
    try {
      vercelWaitUntil(safePromise);
    } catch {
      // Ignore outside active Vercel request context (e.g. local Node or unit tests)
    }
  }

  return safePromise;
}

module.exports = { runInBackground };
