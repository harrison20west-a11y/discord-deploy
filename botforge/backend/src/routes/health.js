// health.js
const express = require('express');
const { db } = require('../lib/db');
const router = express.Router();

router.get('/', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({ status: 'ok', ts: new Date().toISOString(), version: process.env.npm_package_version || '1.0.0' });
  } catch {
    res.status(503).json({ status: 'degraded', error: 'Database unavailable' });
  }
});

module.exports = router;
