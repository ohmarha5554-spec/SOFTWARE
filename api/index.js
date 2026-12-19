const app = require('../backend/src/app');

function normalizeVercelUrl(req) {
  const parsed = new URL(req.url || '/', 'http://localhost');
  const rewrittenPath = parsed.searchParams.get('__path');
  if (rewrittenPath !== null) {
    parsed.searchParams.delete('__path');
    if (parsed.pathname === '/api/index' || parsed.pathname === '/api') {
      const cleanPath = rewrittenPath.startsWith('/') ? rewrittenPath : `/${rewrittenPath}`;
      parsed.pathname = `/api${cleanPath}`;
    }
  } else if (parsed.pathname === '/api/index') {
    parsed.pathname = '/api';
  }
  const qs = parsed.searchParams.toString();
  req.url = `${parsed.pathname}${qs ? `?${qs}` : ''}`;
}

module.exports = (req, res) => {
  normalizeVercelUrl(req);
  return app(req, res);
};
