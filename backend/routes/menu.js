const express = require('express');
const router = express.Router();
const MenuItem = require('../models/MenuItem');

// GET /api/menu
router.get('/', async (req, res) => {
    try {
        const menuItems = await MenuItem.find({}).lean();
        res.json(menuItems);
    } catch (err) {
        console.error("Error reading menu from DB:", err);
        res.status(500).json({ error: 'Failed to fetch menu items' });
    }
});

// POST /api/menu (Add new item)
router.post('/', async (req, res) => {
    const { name, category, price, cost } = req.body;

    if (!name || !category || price === undefined || cost === undefined) {
        return res.status(400).json({ error: 'Missing required fields' });
    }

    try {
        // `id` is stored as a String, so a Mongo sort on it is lexicographic —
        // "9" would beat "33" and we'd keep proposing an id that already exists.
        // Compare numerically instead.
        const existing = await MenuItem.find({}, { id: 1 }).lean();
        const maxIdNum = existing.reduce((max, item) => {
            const n = parseInt(item.id, 10);
            return Number.isNaN(n) ? max : Math.max(max, n);
        }, 0);
        const newId = (maxIdNum + 1).toString();

        const newItem = new MenuItem({
            id: newId,
            name,
            category,
            price: Number(price),
            cost: Number(cost)
        });

        await newItem.save();
        res.status(201).json({ success: true, item: newItem });
    } catch (err) {
        console.error("Error writing menu.json to DB:", err);
        res.status(500).json({ error: 'Failed to save menu item' });
    }
});

// PUT /api/menu/:id (Update an existing item)
router.put('/:id', async (req, res) => {
    const { name, category, price, cost } = req.body;

    const updates = {};
    if (name !== undefined) updates.name = name;
    if (category !== undefined) updates.category = category;
    if (price !== undefined) updates.price = Number(price);
    if (cost !== undefined) updates.cost = Number(cost);

    if (Object.keys(updates).length === 0) {
        return res.status(400).json({ error: 'No updatable fields supplied' });
    }

    try {
        const updated = await MenuItem.findOneAndUpdate(
            { id: req.params.id.toString() },
            updates,
            { new: true, runValidators: true }
        );

        if (!updated) {
            return res.status(404).json({ error: 'Menu item not found' });
        }

        res.json({ success: true, item: updated });
    } catch (err) {
        console.error("Error updating menu item:", err);
        res.status(500).json({ error: 'Failed to update menu item' });
    }
});

// DELETE /api/menu/:id (Remove item)
router.delete('/:id', async (req, res) => {
    try {
        const idStr = req.params.id.toString();
        const deletedItem = await MenuItem.findOneAndDelete({ id: idStr });

        if (!deletedItem) {
            return res.status(404).json({ error: 'Menu item not found' });
        }

        res.json({ success: true, message: 'Item deleted successfully' });
    } catch (err) {
        console.error("Error deleting menu item from DB:", err);
        res.status(500).json({ error: 'Failed to delete menu item' });
    }
});

module.exports = router;
