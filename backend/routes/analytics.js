const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const auth = require('../middleware/auth');
const Order = require('../models/Order');
const MenuItem = require('../models/MenuItem');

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

async function getLiveOrderStats(restaurantName) {
    const target = (restaurantName || '').trim() || 'Standard Restaurant';
    try {
        const [orders, menuItems] = await Promise.all([
            Order.find({ restaurantName: target, status: { $ne: 'CANCELLED' } }).lean(),
            MenuItem.find({ restaurantName: target }).lean(),
        ]);

        const costById = new Map();
        const costByName = new Map();
        for (const m of menuItems) {
            if (m.id) costById.set(m.id, m.cost);
            if (m.name) costByName.set(m.name.toLowerCase(), m.cost);
        }

        let liveRevenue = 0;
        let liveProfit = 0;
        const dailyMap = new Map();

        for (const order of orders) {
            const rev = Number(order.total ?? order.subtotal ?? 0);
            let orderProfit = 0;
            for (const item of (order.items || [])) {
                const qty = item.qty || 1;
                const price = Number(item.price) || 0;
                const cost = costById.get(item.item_id)
                    ?? costByName.get((item.item || '').toLowerCase())
                    ?? price * 0.6;
                orderProfit += (price - cost) * qty;
            }

            liveRevenue += rev;
            liveProfit += orderProfit;

            const dateStr = new Date(order.createdAt || order.timestamp || Date.now())
                .toISOString()
                .slice(0, 10);
            const day = dailyMap.get(dateStr) || { live_revenue: 0, live_profit: 0, live_orders: 0 };
            day.live_revenue += rev;
            day.live_profit += orderProfit;
            day.live_orders += 1;
            dailyMap.set(dateStr, day);
        }

        return {
            live_orders: orders.length,
            live_revenue: Math.round(liveRevenue),
            live_profit: Math.round(liveProfit),
            dailyMap,
        };
    } catch (err) {
        console.error('Error querying live order stats:', err.message);
        return { live_orders: 0, live_revenue: 0, live_profit: 0, dailyMap: new Map() };
    }
}

// GET /api/analytics/revenue
router.get('/revenue', auth, async (req, res) => {
    const globalData = loadJSON('menu_analytics.json');
    if (!globalData) return res.status(503).json({ error: 'ML data not ready. Run the Python pipeline first.' });

    const privateData = getRestaurantData(req.user.restaurantName);
    const stats = privateData?.stats;
    const kpis = globalData.kpis;

    // Market benchmark: what a store of this size would typically turn over
    const perDishRevenue = kpis.total_dishes ? kpis.total_revenue / kpis.total_dishes : 0;
    const live = await getLiveOrderStats(req.user.restaurantName);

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
        live_revenue: live.live_revenue,
        live_orders: live.live_orders,
        live_profit: live.live_profit,
    });
});

// GET /api/analytics/trends
router.get('/trends', auth, async (req, res) => {
    const data = loadJSON('menu_analytics.json');
    if (!data) return res.status(503).json({ error: 'ML data not ready. Run the Python pipeline first.' });

    const privateData = getRestaurantData(req.user.restaurantName);
    const storeRevenue = privateData?.stats?.total_revenue || 0;
    const live = await getLiveOrderStats(req.user.restaurantName);

    const trend = data.daily_trend || [];
    if (!storeRevenue || trend.length === 0) {
        if (live.dailyMap.size === 0) return res.json([]);
        const liveOnly = [...live.dailyMap.entries()]
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([date, d]) => ({
                date,
                revenue: 0,
                profit: 0,
                live_revenue: Math.round(d.live_revenue),
                live_profit: Math.round(d.live_profit),
                live_orders: d.live_orders,
            }));
        return res.json(liveOnly);
    }

    // The pipeline only produces a market-wide daily curve. Reshape it to this
    // store by distributing its actual revenue across the market's daily shape.
    const marketTotal = trend.reduce((sum, t) => sum + (t.revenue || 0), 0) || 1;
    const seenDates = new Set();

    const merged = trend.map(t => {
        seenDates.add(t.date);
        const dayLive = live.dailyMap.get(t.date);
        return {
            date: t.date,
            revenue: Number(((t.revenue / marketTotal) * storeRevenue).toFixed(2)),
            profit: Number(((t.profit / marketTotal) * storeRevenue).toFixed(2)),
            live_revenue: dayLive ? Math.round(dayLive.live_revenue) : 0,
            live_profit: dayLive ? Math.round(dayLive.live_profit) : 0,
            live_orders: dayLive ? dayLive.live_orders : 0,
        };
    });

    for (const [date, d] of [...live.dailyMap.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
        if (!seenDates.has(date)) {
            merged.push({
                date,
                revenue: 0,
                profit: 0,
                live_revenue: Math.round(d.live_revenue),
                live_profit: Math.round(d.live_profit),
                live_orders: d.live_orders,
            });
        }
    }

    res.json(merged);
});

module.exports = router;
