require('dotenv').config();
const express = require('express');
const cors = require('cors');

const app = express();
const rawOrigin = process.env.CORS_ORIGIN || '*';
const corsOrigin = rawOrigin === '*'
  ? '*'
  : rawOrigin.split(',').map((o) => o.trim()).filter(Boolean);

app.use(cors({ origin: corsOrigin }));
app.use(express.json());

app.get('/', (req, res) =>
  res.json({ name: 'Student Skill Exchange Platform API', status: 'ok', health: '/api/health' })
);
app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/skills', require('./routes/skills'));
app.use('/api/matches', require('./routes/matches'));
app.use('/api/sessions', require('./routes/sessions'));
app.use('/api/ratings', require('./routes/ratings'));
app.use('/api/reports', require('./routes/reports'));
app.use('/api/messages', require('./routes/messages'));
app.use('/api/learning', require('./routes/learning'));
app.use('/api/admin', require('./routes/admin'));

app.use((req, res) => res.status(404).json({ error: 'Route not found' }));
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Server error' });
});

module.exports = app;
