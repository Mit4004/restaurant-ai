const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');

// In-memory order store (for demo)
const orders = [];

// Seed with a few demo orders
const demoItems = [
    [{ item: 'Paneer Pizza', qty: 1, price: 320 }, { item: 'Coke', qty: 2, price: 60 }],
    [{ item: 'Chicken Burger', qty: 2, price: 199 }, { item: 'Classic Fries', qty: 1, price: 79 }],
    [{ item: 'Pasta Arrabiata', qty: 1, price: 239 }, { item: 'Garlic Bread', qty: 1, price: 89 }],
    [{ item: 'Veg Thali', qty: 1, price: 299 }, { item: 'Mango Lassi', qty: 1, price: 89 }],
    [{ item: 'BBQ Pizza', qty: 1, price: 360 }, { item: 'Chicken Wings', qty: 1, price: 269 }, { item: 'Pepsi', qty: 1, price: 60 }],
];

const statuses = ['PREPARING', 'READY', 'SERVED', 'CONFIRMED'];
demoItems.forEach((items, idx) => {
    const subtotal = items.reduce((s, i) => s + i.price * i.qty, 0);
    orders.push({
        order_id: `ORD-00${idx + 1}`,
        timestamp: new Date(Date.now() - (idx * 8 * 60000)).toISOString(),
        table_number: `T${idx + 1}`,
        customer_name: ['Rahul', 'Priya', 'Amit', 'Neha', 'Vikram'][idx],
        items,
        subtotal,
        tax: Math.round(subtotal * 0.05),
        total: Math.round(subtotal * 1.05),
        status: statuses[idx % statuses.length],
        source: idx % 2 === 0 ? 'VOICE_ORDER' : 'POS',
    });
});

// GET /api/orders
router.get('/', (req, res) => {
    const sorted = [...orders].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    res.json(sorted);
});

// POST /api/orders
router.post('/', (req, res) => {
    const { items, table_number, customer_name, source } = req.body;
    if (!items || !Array.isArray(items)) return res.status(400).json({ error: 'items array required' });

    const orderId = `ORD-${uuidv4().split('-')[0].toUpperCase()}`;
    const subtotal = items.reduce((s, i) => s + (i.price || 0) * (i.qty || i.quantity || 1), 0);
    const order = {
        order_id: orderId,
        timestamp: new Date().toISOString(),
        table_number: table_number || 'Takeaway',
        customer_name: customer_name || 'Guest',
        items,
        subtotal,
        tax: Math.round(subtotal * 0.05),
        total: Math.round(subtotal * 1.05),
        status: 'CONFIRMED',
        source: source || 'POS',
    };

    orders.unshift(order);
    res.status(201).json({ success: true, order });
});

// GET /api/orders/:id
router.get('/:id', (req, res) => {
    const order = orders.find(o => o.order_id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    res.json(order);
});

// GET /api/orders/:id/kot
router.get('/:id/kot', (req, res) => {
    const order = orders.find(o => o.order_id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const kot = {
        kot_id: `KOT-${order.order_id}`,
        order_id: order.order_id,
        timestamp: order.timestamp,
        table_number: order.table_number,
        customer_name: order.customer_name,
        items: order.items.map(i => ({
            item: i.item,
            qty: i.qty || i.quantity || 1,
            price: i.price,
            subtotal: i.price * (i.qty || i.quantity || 1),
            special_instructions: i.instructions || '',
        })),
        subtotal: order.subtotal,
        tax: order.tax,
        total: order.total,
        status: order.status,
        source: order.source,
        printed_at: new Date().toISOString(),
    };

    res.json(kot);
});

// PATCH /api/orders/:id/status
router.patch('/:id/status', (req, res) => {
    const order = orders.find(o => o.order_id === req.params.id);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    order.status = req.body.status || order.status;
    res.json({ success: true, order });
});

module.exports = router;
