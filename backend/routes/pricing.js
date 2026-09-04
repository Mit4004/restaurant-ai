const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const auth = require('../middleware/auth');

const DATA_DIR = path.join(__dirname, '..', 'data');

// price_suggestions.json is ~20MB — parse it once, then serve from memory.
let suggestions = null;
// item lists grouped by lower-cased restaurant name
let byRestaurant = null;

function loadSuggestions() {
    if (suggestions) return suggestions;

    const fp = path.join(DATA_DIR, 'price_suggestions.json');
    if (!fs.existsSync(fp)) return null;

    suggestions = JSON.parse(fs.readFileSync(fp, 'utf8'));

    byRestaurant = new Map();
    for (const s of suggestions) {
        const key = (s.restaurant_name || '').trim().toLowerCase();
        if (!byRestaurant.has(key)) byRestaurant.set(key, []);
        byRestaurant.get(key).push(s);
    }

    return suggestions;
}

// GET /api/pricing
router.get('/', auth, (req, res) => {
    if (!loadSuggestions()) {
        return res.status(503).json({ error: 'Pricing data not ready. Run the Python pipeline first.' });
    }

    const key = (req.user.restaurantName || '').trim().toLowerCase();
    const rows = byRestaurant.get(key) || [];

    // Biggest profit swings first — that is what an owner should act on today.
    const sorted = [...rows].sort(
        (a, b) => Math.abs(b.est_profit_impact || 0) - Math.abs(a.est_profit_impact || 0)
    );

    res.json(sorted.slice(0, 100));
});

module.exports = router;
