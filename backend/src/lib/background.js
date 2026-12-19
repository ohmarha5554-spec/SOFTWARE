let vercelWaitUntil = null;
try {
  ({ waitUntil: vercelWaitUntil } = require('@vercel/functions'));
} catch {
  // Optional outside Vercel serverless runtime
}

const SYMBOL_FOR_REQ_CONTEXT = Symbol.for('@vercel/request-context');

function hasWaitUntilSupport() {
  if (!process.env.VERCEL) return true;
  return typeof globalThis[SYMBOL_FOR_REQ_CONTEXT]?.get?.()?.waitUntil === 'function';
}

/**
 * Keep asynchronous work alive after an HTTP response finishes when a persistent
 * Node process or active Vercel waitUntil context is available.
 */
function runInBackground(promise, label = 'background task') {
  const safePromise = Promise.resolve(promise).catch((err) => {
    console.error(`[background] ${label} failed:`, err && err.message ? err.message : err);
  });

  if (typeof vercelWaitUntil === 'function') {
    try {
      vercelWaitUntil(safePromise);
    } catch {
      // Ignore outside active Vercel request context
    }
  }

  return safePromise;
}

module.exports = { runInBackground, hasWaitUntilSupport };
