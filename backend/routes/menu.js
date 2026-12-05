const express = require('express');
const router = express.Router();
const MenuItem = require('../models/MenuItem');
const User = require('../models/User');
const { requireAuth, requireAdmin, optionalAuth } = require('../middleware/auth');

const VALID_CATEGORIES = ['Pizza', 'Burger', 'Sides', 'Beverage', 'Dessert', 'Starter', 'Pasta', 'Indian'];

function resolveRestaurantName(req) {
    const fromQuery = typeof req.query?.restaurant === 'string' ? req.query.restaurant.trim() : '';
    const fromUser = typeof req.user?.restaurantName === 'string' ? req.user.restaurantName.trim() : '';
    return fromQuery || fromUser || 'Standard Restaurant';
}

function parseFiniteNumber(val) {
    if (val === '' || val === null || val === undefined || typeof val === 'boolean') {
        return NaN;
    }
    const num = Number(val);
    return Number.isFinite(num) ? num : NaN;
}

// GET /api/menu/restaurants — active restaurants actually present in the app
router.get('/restaurants', async (req, res) => {
    try {
        const [adminRestaurants, menuCounts] = await Promise.all([
            User.find({ role: 'admin', restaurantName: { $exists: true, $ne: '' } }).distinct('restaurantName'),
            MenuItem.aggregate([
                { $match: { restaurantName: { $exists: true, $ne: '' } } },
                { $group: { _id: '$restaurantName', count: { $sum: 1 } } },
            ]),
        ]);

        const countMap = new Map();
        for (const row of menuCounts) {
            const key = (row._id || '').trim();
            if (key) countMap.set(key, row.count);
        }

        const names = new Set(['Standard Restaurant']);
        for (const r of adminRestaurants) {
            const trimmed = (r || '').trim();
            if (trimmed) names.add(trimmed);
        }
        for (const key of countMap.keys()) {
            names.add(key);
        }

        const fallbackCount = countMap.get('Standard Restaurant') || 0;
        const list = Array.from(names)
            .sort((a, b) => {
                if (a === 'Standard Restaurant') return 1;
                if (b === 'Standard Restaurant') return -1;
                return a.localeCompare(b);
            })
            .map(name => ({
                name,
                dish_count: countMap.get(name) || fallbackCount,
                has_custom_menu: countMap.has(name),
            }));

        res.json(list);
    } catch (err) {
        console.error('Error listing active restaurants:', err);
        res.status(500).json({ error: 'Failed to load restaurants' });
    }
});

// GET /api/menu
router.get('/', optionalAuth, async (req, res) => {
    try {
        const restaurantName = resolveRestaurantName(req);
        const menuItems = await MenuItem.find({ restaurantName }).lean();
        res.json(menuItems);
    } catch (err) {
        console.error('Error reading menu from DB:', err);
        res.status(500).json({ error: 'Failed to fetch menu items' });
    }
});

// POST /api/menu (Add new item)
router.post('/', requireAuth, requireAdmin, async (req, res) => {
    const { name, category, price, cost } = req.body;

    if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Valid item name is required' });
    }
    if (!VALID_CATEGORIES.includes(category)) {
        return res.status(400).json({ error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}` });
    }

    const parsedPrice = parseFiniteNumber(price);
    const parsedCost = parseFiniteNumber(cost);
    if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
        return res.status(400).json({ error: 'Price must be a finite number greater than 0' });
    }
    if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        return res.status(400).json({ error: 'Cost must be a finite number >= 0' });
    }

    const restaurantName = req.user.restaurantName || 'Standard Restaurant';

    try {
        // `id` is stored as a String, so compare numerically within this restaurant's menu
        const existing = await MenuItem.find({ restaurantName }, { id: 1 }).lean();
        const maxIdNum = existing.reduce((max, item) => {
            const n = parseInt(item.id, 10);
            return Number.isNaN(n) ? max : Math.max(max, n);
        }, 0);
        const newId = (maxIdNum + 1).toString();

        const newItem = new MenuItem({
            id: newId,
            restaurantName,
            name: name.trim(),
            category,
            price: parsedPrice,
            cost: parsedCost
        });

        await newItem.save();
        res.status(201).json({ success: true, item: newItem });
    } catch (err) {
        if (err.name === 'ValidationError') {
            return res.status(400).json({ error: err.message });
        }
        console.error('Error saving menu item to DB:', err);
        res.status(500).json({ error: 'Failed to save menu item' });
    }
});

// PUT /api/menu/:id (Update an existing item)
router.put('/:id', requireAuth, requireAdmin, async (req, res) => {
    const { name, category, price, cost } = req.body;

    const updates = {};
    if (name !== undefined) {
        if (typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'Name must be a non-empty string' });
        }
        updates.name = name.trim();
    }
    if (category !== undefined) {
        if (!VALID_CATEGORIES.includes(category)) {
            return res.status(400).json({ error: `Invalid category. Must be one of: ${VALID_CATEGORIES.join(', ')}` });
        }
        updates.category = category;
    }
    if (price !== undefined) {
        const parsedPrice = parseFiniteNumber(price);
        if (!Number.isFinite(parsedPrice) || parsedPrice <= 0) {
            return res.status(400).json({ error: 'Price must be a finite number greater than 0' });
        }
        updates.price = parsedPrice;
    }
    if (cost !== undefined) {
        const parsedCost = parseFiniteNumber(cost);
        if (!Number.isFinite(parsedCost) || parsedCost < 0) {
            return res.status(400).json({ error: 'Cost must be a finite number >= 0' });
        }
        updates.cost = parsedCost;
    }

    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No updatable fields supplied' });
    }

    const restaurantName = req.user.restaurantName || 'Standard Restaurant';

    try {
        const updated = await MenuItem.findOneAndUpdate(
            { id: req.params.id.toString(), restaurantName },
            updates,
            { new: true, runValidators: true }
        );

        if (!updated) {
            return res.status(404).json({ error: 'Menu item not found' });
        }

        res.json({ success: true, item: updated });
    } catch (err) {
        if (err.name === 'ValidationError') {
            return res.status(400).json({ error: err.message });
        }
        console.error('Error updating menu item:', err);
        res.status(500).json({ error: 'Failed to update menu item' });
    }
});

// DELETE /api/menu/:id (Remove item)
router.delete('/:id', requireAuth, requireAdmin, async (req, res) => {
    const restaurantName = req.user.restaurantName || 'Standard Restaurant';

    try {
        const idStr = req.params.id.toString();
        const deletedItem = await MenuItem.findOneAndDelete({ id: idStr, restaurantName });

        if (!deletedItem) {
            return res.status(404).json({ error: 'Menu item not found' });
        }

        res.json({ success: true, message: 'Item deleted successfully' });
    } catch (err) {
        console.error('Error deleting menu item from DB:', err);
        res.status(500).json({ error: 'Failed to delete menu item' });
    }
});

module.exports = router;
