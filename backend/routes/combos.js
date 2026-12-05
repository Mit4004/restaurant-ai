const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const Order = require('../models/Order');
const authMiddleware = require('../middleware/auth');

const optionalAuth = authMiddleware.optionalAuth || ((req, res, next) => next());

const DATA_DIR = path.join(__dirname, '..', 'data');

// Cache combo_rules.json in memory
const jsonCache = new Map();

function loadJSON(name) {
    if (jsonCache.has(name)) return jsonCache.get(name);
    const fp = path.join(DATA_DIR, name);
    if (!fs.existsSync(fp)) return null;
    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    jsonCache.set(name, parsed);
    return parsed;
}

// GET /api/combos — returns market combo array (backwards-compatible)
router.get('/', (req, res) => {
    const data = loadJSON('combo_rules.json');
    if (!data) return res.status(503).json({ error: 'Combo data not ready. Run pipeline.py first.' });

    // Sort by profit_uplift_pct descending, return top 20
    const sorted = [...data].sort((a, b) => (b.profit_uplift_pct || 0) - (a.profit_uplift_pct || 0));
    res.json(sorted.slice(0, 20));
});

// GET /api/combos/top
router.get('/top', (req, res) => {
    const data = loadJSON('combo_rules.json');
    if (!data) return res.status(503).json({ error: 'Combo data not ready.' });

    const sorted = [...data].sort((a, b) => (b.lift || 0) - (a.lift || 0));
    res.json(sorted.slice(0, 5));
});

// GET /api/combos/store — live co-occurrence combos from MongoDB Orders
router.get('/store', optionalAuth, async (req, res) => {
    const raw = req.user?.restaurantName || req.query?.restaurant || '';
    const restaurantName = typeof raw === 'string' ? raw.trim() : '';
    if (!restaurantName) return res.json([]);

    try {
        const orders = await Order.find({
            restaurantName,
            status: { $ne: 'CANCELLED' },
        }).lean();

        const totalOrders = orders.length;
        if (totalOrders === 0) return res.json([]);

        const itemCounts = new Map();
        const itemPrices = new Map();
        const pairCounts = new Map();

        for (const order of orders) {
            const uniqueItems = [];
            const seen = new Set();

            for (const it of (order.items || [])) {
                const name = (it.item || '').trim();
                if (!name || seen.has(name)) continue;
                seen.add(name);
                uniqueItems.push(name);
                itemCounts.set(name, (itemCounts.get(name) || 0) + 1);
                if (it.price && !itemPrices.has(name)) {
                    itemPrices.set(name, Number(it.price));
                }
            }

            uniqueItems.sort((a, b) => a.localeCompare(b));
            for (let i = 0; i < uniqueItems.length; i++) {
                for (let j = i + 1; j < uniqueItems.length; j++) {
                    const key = `${uniqueItems[i]}|||${uniqueItems[j]}`;
                    pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
                }
            }
        }

        const storeCombos = [];
        for (const [key, count] of pairCounts.entries()) {
            const [a, b] = key.split('|||');
            const countA = itemCounts.get(a) || 1;
            const countB = itemCounts.get(b) || 1;
            const support = Number((count / totalOrders).toFixed(3));
            const confidence = Number((count / countA).toFixed(3));
            const expected = (countA / totalOrders) * (countB / totalOrders);
            const lift = expected > 0 ? Number(((count / totalOrders) / expected).toFixed(2)) : 1;
            const originalPrice = Math.round((itemPrices.get(a) || 0) + (itemPrices.get(b) || 0));
            const comboPrice = Math.round(originalPrice * 0.92);

            storeCombos.push({
                antecedents: [a],
                consequents: [b],
                items: [a, b],
                co_occurrence_count: count,
                support,
                confidence,
                lift,
                original_price: originalPrice,
                combo_price: comboPrice,
                profit_uplift_pct: Number(((1 - 0.92) * 100 + lift * 2).toFixed(1)),
                source: 'live_orders',
            });
        }

        storeCombos.sort((a, b) =>
            (b.co_occurrence_count - a.co_occurrence_count) || (b.lift - a.lift)
        );

        res.json(storeCombos.slice(0, 10));
    } catch (err) {
        console.error('Error computing live store combos:', err.message);
        res.status(500).json({ error: 'Failed to compute store combos' });
    }
});

module.exports = router;
