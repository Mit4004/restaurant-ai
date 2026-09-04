const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', 'data');

function loadJSON(name) {
    const fp = path.join(DATA_DIR, name);
    if (!fs.existsSync(fp)) return null;
    return JSON.parse(fs.readFileSync(fp, 'utf8'));
}

// GET /api/combos
router.get('/', (req, res) => {
    const data = loadJSON('combo_rules.json');
    if (!data) return res.status(503).json({ error: 'Combo data not ready. Run pipeline.py first.' });

    // Sort by profit_uplift_pct descending, return top 20
    const sorted = [...data].sort((a, b) => b.profit_uplift_pct - a.profit_uplift_pct);
    res.json(sorted.slice(0, 20));
});

// GET /api/combos/top
router.get('/top', (req, res) => {
    const data = loadJSON('combo_rules.json');
    if (!data) return res.status(503).json({ error: 'Combo data not ready.' });

    const sorted = [...data].sort((a, b) => b.lift - a.lift);
    res.json(sorted.slice(0, 5));
});

module.exports = router;
