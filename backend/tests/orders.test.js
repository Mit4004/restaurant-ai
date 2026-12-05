const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const Order = require('../models/Order');
const User = require('../models/User');
const ordersRouter = require('../routes/orders');
const { dispatch } = require('./httpHelper');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key_restaurant_ai_2024';

describe('Order Persistence & Unified Checkout / KOT', () => {
    const origSave = Order.prototype.save;
    const origFind = Order.find;
    const origFindOne = Order.findOne;
    const origFindOneAndUpdate = Order.findOneAndUpdate;
    const origUserFindById = User.findById;

    afterEach(() => {
        Order.prototype.save = origSave;
        Order.find = origFind;
        Order.findOne = origFindOne;
        Order.findOneAndUpdate = origFindOneAndUpdate;
        User.findById = origUserFindById;
    });

    it('Order schema validates required fields, statuses, and defaults', () => {
        const order = new Order({
            order_id: 'ORD-1234',
            kot_id: 'KOT-ORD-1234',
            items: [{ item_id: '1', item: 'Paneer Pizza', qty: 2, price: 250 }],
            subtotal: 500,
            tax: 25,
            total: 525,
        });
        assert.equal(order.restaurantName, 'Standard Restaurant');
        assert.equal(order.status, 'CONFIRMED');
        assert.equal(order.validateSync(), undefined);

        const badOrder = new Order({
            order_id: 'ORD-BAD',
            kot_id: 'KOT-BAD',
            items: [],
            subtotal: 0,
            tax: 0,
            total: 0,
            status: 'INVALID_STATUS',
        });
        const err = badOrder.validateSync();
        assert.ok(err.errors.items);
        assert.ok(err.errors.status);
    });

    it('POST /api/orders creates unified Order + KOT with 5% tax and restaurantName', async () => {
        let savedOrder = null;
        Order.prototype.save = async function () { savedOrder = this; return this; };

        const app = express();
        app.use(express.json());
        app.use('/api/orders', ordersRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/orders',
            body: {
                items: [
                    { item_id: '1', item: 'Paneer Pizza', qty: 2, price: 200, instructions: 'extra spicy' },
                    { item_id: '2', item: 'Coke', qty: 1, price: 60 },
                ],
                table_number: 'T-04',
                customer_name: 'Aarav',
                restaurantName: 'Spice Villa',
                source: 'VOICE_ORDER',
            },
        });

        assert.equal(resp.status, 201);
        const data = await resp.json();
        assert.equal(data.success, true);
        assert.ok(data.order.order_id.startsWith('ORD-'));
        assert.equal(data.order.kot_id, `KOT-${data.order.order_id}`);
        assert.equal(data.kot.kot_id, data.order.kot_id);
        assert.equal(data.kot.order_id, data.order.order_id);
        assert.equal(data.order.restaurantName, 'Spice Villa');
        assert.equal(data.order.subtotal, 460);
        assert.equal(data.order.tax, 23);
        assert.equal(data.order.total, 483);
        assert.equal(savedOrder.restaurantName, 'Spice Villa');
    });

    it('GET /api/orders and PATCH /api/orders/:id/status enforce admin RBAC and restaurant scoping', async () => {
        let findFilter = null;
        let patchFilter = null;

        Order.find = (filter) => {
            findFilter = filter;
            return {
                sort: () => ({
                    lean: async () => [{
                        order_id: 'ORD-1',
                        kot_id: 'KOT-ORD-1',
                        restaurantName: filter.restaurantName,
                        items: [{ item: 'Coke', qty: 1, price: 60 }],
                        subtotal: 60,
                        tax: 3,
                        total: 63,
                        status: 'CONFIRMED',
                    }],
                }),
            };
        };

        Order.findOne = async (filter) => ({
            order_id: filter.order_id,
            restaurantName: filter.restaurantName,
            status: 'CONFIRMED',
        });

        Order.findOneAndUpdate = async (filter, update) => {
            patchFilter = filter;
            return {
                order_id: filter.order_id,
                kot_id: `KOT-${filter.order_id}`,
                restaurantName: filter.restaurantName,
                items: [{ item: 'Coke', qty: 1, price: 60 }],
                subtotal: 60,
                tax: 3,
                total: 63,
                status: update.status,
            };
        };

        User.findById = async (id) => (
            id === 'admin1'
                ? { role: 'admin', restaurantName: 'Spice Villa' }
                : { role: 'user', restaurantName: 'Spice Villa' }
        );

        const app = express();
        app.use(express.json());
        app.use('/api/orders', ordersRouter);

        const adminToken = jwt.sign({ user: { id: 'admin1', role: 'admin', restaurantName: 'Spice Villa' } }, JWT_SECRET);
        const userToken = jwt.sign({ user: { id: 'user1', role: 'user', restaurantName: 'Spice Villa' } }, JWT_SECRET);

        const unauth = await dispatch(app, { method: 'GET', url: '/api/orders' });
        assert.equal(unauth.status, 401);

        const nonAdmin = await dispatch(app, {
            method: 'GET',
            url: '/api/orders',
            headers: { 'x-auth-token': userToken },
        });
        assert.equal(nonAdmin.status, 403);

        const adminList = await dispatch(app, {
            method: 'GET',
            url: '/api/orders',
            headers: { 'x-auth-token': adminToken },
        });
        assert.equal(adminList.status, 200);
        assert.deepEqual(findFilter, { restaurantName: 'Spice Villa' });

        const badStatus = await dispatch(app, {
            method: 'PATCH',
            url: '/api/orders/ORD-1/status',
            headers: { 'x-auth-token': adminToken },
            body: { status: 'UNKNOWN' },
        });
        assert.equal(badStatus.status, 400);

        const patched = await dispatch(app, {
            method: 'PATCH',
            url: '/api/orders/ORD-1/status',
            headers: { 'x-auth-token': adminToken },
            body: { status: 'PREPARING' },
        });
        assert.equal(patched.status, 200);
        const patchedData = await patched.json();
        assert.equal(patchedData.order.status, 'PREPARING');
        assert.deepEqual(patchFilter, { order_id: 'ORD-1', restaurantName: 'Spice Villa' });
    });

    it('GET /api/orders/:id and GET /api/orders/:id/kot allow public order tracking', async () => {
        Order.findOne = (filter) => ({
            lean: async () => (filter.order_id === 'ORD-99' ? {
                order_id: 'ORD-99',
                kot_id: 'KOT-ORD-99',
                restaurantName: 'Standard Restaurant',
                table_number: 'T-01',
                customer_name: 'Meera',
                items: [{ item_id: '1', item: 'Mango Lassi', qty: 1, price: 80 }],
                subtotal: 80,
                tax: 4,
                total: 84,
                status: 'READY',
            } : null),
        });

        const app = express();
        app.use('/api/orders', ordersRouter);

        const ordRes = await dispatch(app, { method: 'GET', url: '/api/orders/ORD-99' });
        assert.equal(ordRes.status, 200);
        const ord = await ordRes.json();
        assert.equal(ord.status, 'READY');

        const kotRes = await dispatch(app, { method: 'GET', url: '/api/orders/ORD-99/kot' });
        assert.equal(kotRes.status, 200);
        const kot = await kotRes.json();
        assert.equal(kot.kot_id, 'KOT-ORD-99');
        assert.equal(kot.items[0].item, 'Mango Lassi');
    });
});
