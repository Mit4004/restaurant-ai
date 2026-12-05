const express = require('express');
const router = express.Router();
const { v4: uuidv4 } = require('uuid');
const Order = require('../models/Order');
const { requireAuth, requireAdmin, optionalAuth } = require('../middleware/auth');

const VALID_STATUSES = ['CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'];
const ALLOWED_TRANSITIONS = {
    CONFIRMED: ['PREPARING', 'CANCELLED'],
    PREPARING: ['READY', 'CANCELLED'],
    READY: ['SERVED', 'CANCELLED'],
    SERVED: [],
    CANCELLED: []
};

// SSE clients grouped by restaurantName -> Set<res>
const sseClients = new Map();

function broadcastOrderEvent(restaurantName, type, order) {
    const key = restaurantName || 'Standard Restaurant';
    const clients = sseClients.get(key);
    if (!clients || clients.size === 0) return;

    const payload = JSON.stringify({ type, order });
    for (const clientRes of clients) {
        if (clientRes.writableEnded || clientRes.destroyed) {
            clients.delete(clientRes);
            continue;
        }
        try {
            clientRes.write(`event: ${type}\ndata: ${payload}\n\n`);
        } catch (_) {
            clients.delete(clientRes);
        }
    }
}

function serializeOrder(orderDoc) {
    const obj = typeof orderDoc.toObject === 'function' ? orderDoc.toObject() : { ...orderDoc };
    return {
        ...obj,
        timestamp: obj.createdAt || obj.timestamp || new Date().toISOString()
    };
}

function buildKotFromOrder(orderObj) {
    return {
        kot_id: orderObj.kot_id,
        order_id: orderObj.order_id,
        restaurantName: orderObj.restaurantName,
        timestamp: orderObj.timestamp || orderObj.createdAt,
        table_number: orderObj.table_number,
        customer_name: orderObj.customer_name,
        items: (orderObj.items || []).map(i => ({
            item_id: i.item_id || '',
            item: i.item,
            qty: i.qty || 1,
            price: i.price || 0,
            subtotal: (i.price || 0) * (i.qty || 1),
            special_instructions: i.instructions || ''
        })),
        subtotal: orderObj.subtotal,
        tax: orderObj.tax,
        total: orderObj.total,
        status: orderObj.status,
        source: orderObj.source,
        printed_at: new Date().toISOString()
    };
}

function badRequest(message) {
    const err = new Error(message);
    err.statusCode = 400;
    return err;
}

async function createOrderAndKot({ items, table_number, customer_name, restaurantName, source }) {
    if (!Array.isArray(items) || items.length === 0) {
        throw badRequest('items array required');
    }

    const normalizedItems = items.map(i => {
        if (!i || typeof i !== 'object') {
            throw badRequest('Each order item must be an object');
        }
        const itemName = typeof i.item === 'string' ? i.item.trim() : (typeof i.name === 'string' ? i.name.trim() : '');
        if (!itemName) {
            throw badRequest('Each order item must have a valid item name');
        }

        const rawQty = i.qty !== undefined ? i.qty : (i.quantity !== undefined ? i.quantity : 1);
        if (rawQty === '' || rawQty === null || typeof rawQty === 'boolean') {
            throw badRequest(`Invalid quantity for "${itemName}"`);
        }
        const parsedQty = Number(rawQty);
        if (!Number.isInteger(parsedQty) || parsedQty <= 0) {
            throw badRequest(`Quantity for "${itemName}" must be a positive integer`);
        }

        const rawPrice = i.price;
        if (rawPrice === '' || rawPrice === null || rawPrice === undefined || typeof rawPrice === 'boolean') {
            throw badRequest(`Price is required for "${itemName}"`);
        }
        const parsedPrice = Number(rawPrice);
        if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
            throw badRequest(`Price for "${itemName}" must be a non-negative finite number`);
        }

        return {
            item_id: (i.item_id || i.id || '').toString(),
            item: itemName,
            qty: parsedQty,
            price: parsedPrice,
            instructions: typeof i.instructions === 'string' ? i.instructions : ''
        };
    });

    const subtotal = normalizedItems.reduce((sum, i) => sum + i.price * i.qty, 0);
    const tax = Math.round(subtotal * 0.05);
    const total = subtotal + tax;

    const order_id = `ORD-${uuidv4().split('-')[0].toUpperCase()}`;
    const kot_id = `KOT-${order_id}`;
    const resolvedRestaurant = (typeof restaurantName === 'string' && restaurantName.trim())
        ? restaurantName.trim()
        : 'Standard Restaurant';

    const orderDoc = new Order({
        order_id,
        kot_id,
        restaurantName: resolvedRestaurant,
        table_number: (typeof table_number === 'string' && table_number.trim()) ? table_number.trim() : 'Takeaway',
        customer_name: (typeof customer_name === 'string' && customer_name.trim()) ? customer_name.trim() : 'Guest',
        source: (typeof source === 'string' && source.trim()) ? source.trim() : 'POS',
        items: normalizedItems,
        subtotal,
        tax,
        total,
        status: 'CONFIRMED'
    });

    await orderDoc.save();
    const order = serializeOrder(orderDoc);
    const kot = buildKotFromOrder(order);

    broadcastOrderEvent(resolvedRestaurant, 'order_created', order);

    return { order, kot };
}

// GET /api/orders/stream (SSE per restaurantName)
router.get('/stream', requireAuth, requireAdmin, (req, res) => {
    const restaurantName = req.user.restaurantName || 'Standard Restaurant';

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    if (!sseClients.has(restaurantName)) {
        sseClients.set(restaurantName, new Set());
    }
    const clients = sseClients.get(restaurantName);
    clients.add(res);

    res.write(`event: connected\ndata: ${JSON.stringify({ restaurantName })}\n\n`);

    const heartbeat = setInterval(() => {
        if (res.writableEnded || res.destroyed) {
            clearInterval(heartbeat);
            clients.delete(res);
            return;
        }
        try {
            res.write(': ping\n\n');
        } catch (_) {
            clearInterval(heartbeat);
            clients.delete(res);
        }
    }, 25000);
    heartbeat.unref?.();

    req.on('close', () => {
        clearInterval(heartbeat);
        clients.delete(res);
        if (clients.size === 0) {
            sseClients.delete(restaurantName);
        }
    });
});

// GET /api/orders (Admin, scoped to restaurantName)
router.get('/', requireAuth, requireAdmin, async (req, res) => {
    try {
        const restaurantName = req.user.restaurantName || 'Standard Restaurant';
        const docs = await Order.find({ restaurantName }).sort({ createdAt: -1 }).lean();
        res.json(docs.map(serializeOrder));
    } catch (err) {
        console.error('Error fetching orders:', err);
        res.status(500).json({ error: 'Failed to fetch orders' });
    }
});

// POST /api/orders (optionalAuth, creates Order + KOT)
router.post('/', optionalAuth, async (req, res) => {
    try {
        const { items, table_number, customer_name, restaurantName, source } = req.body;
        if (!Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ error: 'items array required' });
        }

        const resolvedRestaurant =
            (typeof restaurantName === 'string' && restaurantName.trim()) ||
            req.user?.restaurantName ||
            'Standard Restaurant';

        const { order, kot } = await createOrderAndKot({
            items,
            table_number,
            customer_name,
            restaurantName: resolvedRestaurant,
            source
        });

        res.status(201).json({ success: true, order, kot });
    } catch (err) {
        console.error('Error creating order:', err);
        res.status(err.statusCode || 500).json({ error: err.message || 'Failed to create order' });
    }
});

// GET /api/orders/:id (Order tracking)
router.get('/:id', async (req, res) => {
    try {
        const doc = await Order.findOne({ order_id: req.params.id }).lean();
        if (!doc) return res.status(404).json({ error: 'Order not found' });
        res.json(serializeOrder(doc));
    } catch (err) {
        console.error('Error fetching order:', err);
        res.status(500).json({ error: 'Failed to fetch order' });
    }
});

// GET /api/orders/:id/kot (KOT tracking/printing)
router.get('/:id/kot', async (req, res) => {
    try {
        const doc = await Order.findOne({ order_id: req.params.id }).lean();
        if (!doc) return res.status(404).json({ error: 'Order not found' });
        res.json(buildKotFromOrder(serializeOrder(doc)));
    } catch (err) {
        console.error('Error fetching KOT:', err);
        res.status(500).json({ error: 'Failed to fetch KOT' });
    }
});

// PATCH /api/orders/:id/status (Admin, scoped to restaurantName)
router.patch('/:id/status', requireAuth, requireAdmin, async (req, res) => {
    try {
        const { status } = req.body;
        if (!status || !VALID_STATUSES.includes(status)) {
            return res.status(400).json({ error: `Invalid status. Must be one of: ${VALID_STATUSES.join(', ')}` });
        }

        const restaurantName = req.user.restaurantName || 'Standard Restaurant';
        const existing = await Order.findOne({ order_id: req.params.id, restaurantName });

        if (!existing) {
            return res.status(404).json({ error: 'Order not found' });
        }

        if (existing.status !== status) {
            const allowed = ALLOWED_TRANSITIONS[existing.status] || [];
            if (!allowed.includes(status)) {
                return res.status(400).json({
                    error: `Cannot transition order from ${existing.status} to ${status}`
                });
            }
        }

        const updated = await Order.findOneAndUpdate(
            { order_id: req.params.id, restaurantName },
            { status },
            { new: true, runValidators: true }
        );

        const order = serializeOrder(updated);
        broadcastOrderEvent(restaurantName, 'order_updated', order);

        res.json({ success: true, order });
    } catch (err) {
        console.error('Error updating order status:', err);
        res.status(500).json({ error: 'Failed to update order status' });
    }
});

router.createOrderAndKot = createOrderAndKot;
module.exports = router;
