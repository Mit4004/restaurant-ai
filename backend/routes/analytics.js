const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const auth = require('../middleware/auth');

const DATA_DIR = path.join(__dirname, '..', 'data');

// The ML artefacts are large (10-20MB) and only change when the Python
// pipeline reruns, so parse each file once and keep it in memory.
const cache = new Map();

function loadJSON(name) {
    if (cache.has(name)) return cache.get(name);

    const fp = path.join(DATA_DIR, name);
    if (!fs.existsSync(fp)) return null;

    const parsed = JSON.parse(fs.readFileSync(fp, 'utf8'));
    cache.set(name, parsed);
    return parsed;
}

// Restaurant names come from user input, so match them case-insensitively
// rather than requiring an exact byte-for-byte key.
let nameIndex = null;
function resolveRestaurantKey(registry, resName) {
    if (!resName) return null;
    if (registry.stats[resName]) return resName;

    if (!nameIndex) {
        nameIndex = new Map();
        for (const key of Object.keys(registry.stats)) {
            nameIndex.set(key.trim().toLowerCase(), key);
        }
    }
    return nameIndex.get(resName.trim().toLowerCase()) || null;
}

function getRestaurantData(resName) {
    const registry = loadJSON('restaurant_registry.json');
    if (!registry) return null;

    const key = resolveRestaurantKey(registry, resName);
    if (!key) return { matched: false, stats: null, items: [] };

    return {
        matched: true,
        key,
        stats: registry.stats[key] || null,
        // Only ~50 of the 862 registry restaurants carry dish-level rows.
        items: (registry.top_items[key] || []).slice(0, 100),
    };
}

// GET /api/analytics/restaurants — names an owner account can be linked to
router.get('/restaurants', (req, res) => {
    const registry = loadJSON('restaurant_registry.json');
    if (!registry) return res.status(503).json({ error: 'ML data not ready.' });

    const q = (req.query.q || '').trim().toLowerCase();
    let names = Object.keys(registry.stats);

    if (q) names = names.filter(n => n.toLowerCase().includes(q));

    // Restaurants with dish-level data give the richest dashboard, so surface those first
    names.sort((a, b) => {
        const aHas = registry.top_items[a] ? 1 : 0;
        const bHas = registry.top_items[b] ? 1 : 0;
        if (aHas !== bHas) return bHas - aHas;
        return a.localeCompare(b);
    });

    res.json(names.slice(0, 100).map(name => ({
        name,
        has_dish_data: Boolean(registry.top_items[name]),
    })));
});

// GET /api/analytics/menu
router.get('/menu', auth, (req, res) => {
    const globalData = loadJSON('menu_analytics.json');
    if (!globalData) return res.status(503).json({ error: 'ML data not ready. Run the Python pipeline first.' });

    const privateData = getRestaurantData(req.user.restaurantName);

    res.json({
        restaurant_name: req.user.restaurantName,
        matched: privateData?.matched ?? false,
        items: privateData?.items || [],
        market_stats: globalData.kpis,
        category_summary: globalData.category_summary,
    });
});

// GET /api/analytics/revenue
router.get('/revenue', auth, (req, res) => {
    const globalData = loadJSON('menu_analytics.json');
    if (!globalData) return res.status(503).json({ error: 'ML data not ready. Run the Python pipeline first.' });

    const privateData = getRestaurantData(req.user.restaurantName);
    const stats = privateData?.stats;
    const kpis = globalData.kpis;

    // Market benchmark: what a store of this size would typically turn over
    const perDishRevenue = kpis.total_dishes ? kpis.total_revenue / kpis.total_dishes : 0;

    res.json({
        matched: privateData?.matched ?? false,
        total_revenue: stats?.total_revenue ?? 0,
        total_profit: stats?.total_profit ?? 0,
        total_orders: stats?.total_orders ?? 0,
        avg_order_value: stats?.avg_order_value ?? 0,
        avg_rating: stats?.avg_rating ?? 0,
        dish_count: stats?.dish_count ?? 0,
        market_avg_revenue: perDishRevenue * (stats?.dish_count || 0),
        market_margin_pct: kpis.overall_margin_pct,
        overall_margin_pct: stats?.total_revenue
            ? Number(((stats.total_profit / stats.total_revenue) * 100).toFixed(1))
            : 0,
    });
});

// GET /api/analytics/trends
router.get('/trends', auth, (req, res) => {
    const data = loadJSON('menu_analytics.json');
    if (!data) return res.status(503).json({ error: 'ML data not ready. Run the Python pipeline first.' });

    const privateData = getRestaurantData(req.user.restaurantName);
    const storeRevenue = privateData?.stats?.total_revenue || 0;

    const trend = data.daily_trend || [];
    if (!storeRevenue || trend.length === 0) return res.json([]);

    // The pipeline only produces a market-wide daily curve. Reshape it to this
    // store by distributing its actual revenue across the market's daily shape.
    const marketTotal = trend.reduce((sum, t) => sum + (t.revenue || 0), 0) || 1;

    res.json(trend.map(t => ({
        date: t.date,
        revenue: Number(((t.revenue / marketTotal) * storeRevenue).toFixed(2)),
        profit: Number(((t.profit / marketTotal) * storeRevenue).toFixed(2)),
    })));
});

module.exports = router;
