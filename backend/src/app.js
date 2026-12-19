require('dotenv').config();
const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const { ensureSeeded } = require('./seed');

if (process.env.VERCEL || process.env.AUTO_SEED === 'true') {
  ensureSeeded();
}

const app = express();
const rawOrigin = process.env.CORS_ORIGIN || '*';
const corsOrigin = rawOrigin === '*'
  ? '*'
  : rawOrigin.split(',').map((o) => o.trim()).filter(Boolean);

app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/skills', require('./routes/skills'));
app.use('/api/availability', require('./routes/availability'));
app.use('/api/matches', require('./routes/matches'));
app.use('/api/sessions', require('./routes/sessions'));
app.use('/api/ratings', require('./routes/ratings'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/learning', require('./routes/learning'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/admin', require('./routes/admin'));

const frontendDist = path.join(__dirname, '..', '..', 'frontend', 'dist');
const hasFrontendBuild = fs.existsSync(path.join(frontendDist, 'index.html'));

if (hasFrontendBuild) {
  app.use(express.static(frontendDist));
} else {
  app.get('/', (req, res) =>
    res.json({ name: 'Student Skill Exchange Platform API', status: 'ok', health: '/api/health' })
  );
}

app.use('/api', (req, res) => res.status(404).json({ error: 'Route not found' }));

if (hasFrontendBuild) {
  app.get('/{*splat}', (req, res) => res.sendFile(path.join(frontendDist, 'index.html')));
} else {
  app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
}

app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

module.exports = app;
