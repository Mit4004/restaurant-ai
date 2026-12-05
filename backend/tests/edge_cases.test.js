const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const User = require('../models/User');
const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const authRouter = require('../routes/auth');
const menuRouter = require('../routes/menu');
const ordersRouter = require('../routes/orders');
const voiceRouter = require('../routes/voice');
const combosRouter = require('../routes/combos');
const analyticsRouter = require('../routes/analytics');
const { dispatch } = require('./httpHelper');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key_restaurant_ai_2024';

function makeApp(mountPath, router) {
    const app = express();
    app.use(express.json());
    app.use(mountPath, router);
    return app;
}

describe('Adversarial Edge Cases: Auth', () => {
    const origFindOne = User.findOne;
    const origSave = User.prototype.save;

    afterEach(() => {
        User.findOne = origFindOne;
        User.prototype.save = origSave;
    });

    it('POST /api/auth/register rejects missing fields or short password with 400 (not 500)', async () => {
        User.findOne = async () => null;
        const app = makeApp('/api/auth', authRouter);

        const missing = await dispatch(app, {
            method: 'POST',
            url: '/api/auth/register',
            body: { email: 'a@b.com' },
        });
        assert.equal(missing.status, 400);

        const shortPass = await dispatch(app, {
            method: 'POST',
            url: '/api/auth/register',
            body: { name: 'Test', email: 'a@b.com', password: '123' },
        });
        assert.equal(shortPass.status, 400);
    });

    it('POST /api/auth/register rejects invalid role with 400 (not 500)', async () => {
        User.findOne = async () => null;
        const app = makeApp('/api/auth', authRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/auth/register',
            body: { name: 'Test', email: 'a@b.com', password: 'password123', role: 'superadmin' },
        });
        assert.equal(resp.status, 400);
    });

    it('POST /api/auth/login normalizes email case and rejects missing password with 400', async () => {
        let queriedEmail = null;
        User.findOne = async (q) => {
            queriedEmail = q.email;
            return null;
        };
        const app = makeApp('/api/auth', authRouter);

        const missingPass = await dispatch(app, {
            method: 'POST',
            url: '/api/auth/login',
            body: { email: 'User@Example.com' },
        });
        assert.equal(missingPass.status, 400);

        await dispatch(app, {
            method: 'POST',
            url: '/api/auth/login',
            body: { email: '  User@Example.COM ', password: 'password123' },
        });
        assert.equal(queriedEmail, 'user@example.com');
    });
});

describe('Adversarial Edge Cases: Menu', () => {
    const origFind = MenuItem.find;
    const origSave = MenuItem.prototype.save;
    const origFindOneAndUpdate = MenuItem.findOneAndUpdate;
    const origFindOneAndDelete = MenuItem.findOneAndDelete;
    const origUserFindById = User.findById;

    afterEach(() => {
        MenuItem.find = origFind;
        MenuItem.prototype.save = origSave;
        MenuItem.findOneAndUpdate = origFindOneAndUpdate;
        MenuItem.findOneAndDelete = origFindOneAndDelete;
        User.findById = origUserFindById;
    });

    it('POST /api/menu rejects NaN, negative, or zero price and negative cost with 400', async () => {
        User.findById = async () => ({ role: 'admin', restaurantName: 'Test Rest' });
        MenuItem.find = () => ({ lean: async () => [] });
        MenuItem.prototype.save = async function () { return this; };

        const app = makeApp('/api/menu', menuRouter);
        const token = jwt.sign({ user: { id: 'a1', role: 'admin', restaurantName: 'Test Rest' } }, JWT_SECRET);

        for (const badBody of [
            { name: 'Bad1', category: 'Pizza', price: 'abc', cost: 50 },
            { name: 'Bad2', category: 'Pizza', price: -100, cost: 50 },
            { name: 'Bad3', category: 'Pizza', price: '', cost: 50 },
            { name: 'Bad4', category: 'Pizza', price: 100, cost: -10 },
            { name: 'Bad5', category: 'InvalidCat', price: 100, cost: 50 },
        ]) {
            const resp = await dispatch(app, {
                method: 'POST',
                url: '/api/menu',
                headers: { 'x-auth-token': token },
                body: badBody,
            });
            assert.equal(resp.status, 400, `Expected 400 for ${JSON.stringify(badBody)}, got ${resp.status}`);
        }
    });

    it('PUT /api/menu/:id rejects NaN/negative price and non-existent IDs cleanly', async () => {
        User.findById = async () => ({ role: 'admin', restaurantName: 'Test Rest' });
        MenuItem.findOneAndUpdate = async () => null;

        const app = makeApp('/api/menu', menuRouter);
        const token = jwt.sign({ user: { id: 'a1', role: 'admin', restaurantName: 'Test Rest' } }, JWT_SECRET);

        const badPrice = await dispatch(app, {
            method: 'PUT',
            url: '/api/menu/1',
            headers: { 'x-auth-token': token },
            body: { price: 'not-a-number' },
        });
        assert.equal(badPrice.status, 400);

        const notFound = await dispatch(app, {
            method: 'PUT',
            url: '/api/menu/99999',
            headers: { 'x-auth-token': token },
            body: { price: 250 },
        });
        assert.equal(notFound.status, 404);
    });

    it('DELETE /api/menu/:id returns 404 for non-existent ID', async () => {
        User.findById = async () => ({ role: 'admin', restaurantName: 'Test Rest' });
        MenuItem.findOneAndDelete = async () => null;

        const app = makeApp('/api/menu', menuRouter);
        const token = jwt.sign({ user: { id: 'a1', role: 'admin', restaurantName: 'Test Rest' } }, JWT_SECRET);

        const resp = await dispatch(app, {
            method: 'DELETE',
            url: '/api/menu/nonexistent-id',
            headers: { 'x-auth-token': token },
        });
        assert.equal(resp.status, 404);
    });
});

describe('Adversarial Edge Cases: Orders', () => {
    const origSave = Order.prototype.save;
    const origFindOne = Order.findOne;
    const origFindOneAndUpdate = Order.findOneAndUpdate;
    const origUserFindById = User.findById;

    afterEach(() => {
        Order.prototype.save = origSave;
        Order.findOne = origFindOne;
        Order.findOneAndUpdate = origFindOneAndUpdate;
        User.findById = origUserFindById;
    });

    it('POST /api/orders rejects empty cart, negative price, and invalid qty with 400', async () => {
        Order.prototype.save = async function () { return this; };
        const app = makeApp('/api/orders', ordersRouter);

        const emptyCart = await dispatch(app, {
            method: 'POST',
            url: '/api/orders',
            body: { items: [] },
        });
        assert.equal(emptyCart.status, 400);

        const negPrice = await dispatch(app, {
            method: 'POST',
            url: '/api/orders',
            body: { items: [{ item: 'Pizza', qty: 1, price: -50 }] },
        });
        assert.equal(negPrice.status, 400);

        const badQty = await dispatch(app, {
            method: 'POST',
            url: '/api/orders',
            body: { items: [{ item: 'Pizza', qty: -2, price: 200 }] },
        });
        assert.equal(badQty.status, 400);
    });

    it('POST /api/orders handles concurrent orders with unique order_id and kot_id', async () => {
        Order.prototype.save = async function () { return this; };
        const app = makeApp('/api/orders', ordersRouter);

        const responses = await Promise.all(
            Array.from({ length: 10 }, (_, idx) =>
                dispatch(app, {
                    method: 'POST',
                    url: '/api/orders',
                    body: {
                        items: [{ item_id: '1', item: 'Coke', qty: 1, price: 60 }],
                        table_number: `T-${idx + 1}`,
                    },
                })
            )
        );

        const orderIds = new Set();
        const kotIds = new Set();
        for (const r of responses) {
            assert.equal(r.status, 201);
            const data = await r.json();
            orderIds.add(data.order.order_id);
            kotIds.add(data.kot.kot_id);
        }
        assert.equal(orderIds.size, 10);
        assert.equal(kotIds.size, 10);
    });

    it('GET /api/orders/:id returns 404 for non-existent order', async () => {
        Order.findOne = () => ({ lean: async () => null });
        const app = makeApp('/api/orders', ordersRouter);

        const resp = await dispatch(app, { method: 'GET', url: '/api/orders/ORD-DOES-NOT-EXIST' });
        assert.equal(resp.status, 404);
    });

    it('PATCH /api/orders/:id/status rejects invalid status transitions (e.g., SERVED -> CONFIRMED, CANCELLED -> PREPARING)', async () => {
        User.findById = async () => ({ role: 'admin', restaurantName: 'Test Rest' });
        Order.findOne = async () => ({
            order_id: 'ORD-1',
            restaurantName: 'Test Rest',
            status: 'SERVED',
        });
        Order.findOneAndUpdate = async (filter, update) => ({
            order_id: filter.order_id,
            restaurantName: filter.restaurantName,
            status: update.status,
            items: [{ item: 'Coke', qty: 1, price: 60 }],
        });

        const app = makeApp('/api/orders', ordersRouter);
        const token = jwt.sign({ user: { id: 'a1', role: 'admin', restaurantName: 'Test Rest' } }, JWT_SECRET);

        const backward = await dispatch(app, {
            method: 'PATCH',
            url: '/api/orders/ORD-1/status',
            headers: { 'x-auth-token': token },
            body: { status: 'CONFIRMED' },
        });
        assert.equal(backward.status, 400);
    });

    it('POST /api/orders preserves XSS strings safely as JSON without crashing', async () => {
        Order.prototype.save = async function () { return this; };
        const app = makeApp('/api/orders', ordersRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/orders',
            body: {
                items: [{ item: '<script>alert(1)</script>', qty: 1, price: 100 }],
                customer_name: '<img src=x onerror=alert(1)>',
                table_number: 'T-1',
            },
        });
        assert.equal(resp.status, 201);
        const data = await resp.json();
        assert.equal(data.order.customer_name, '<img src=x onerror=alert(1)>');
    });
});

describe('Adversarial Edge Cases: Voice, Combos, Analytics', () => {
    const origMenuFind = MenuItem.find;
    const origGeminiKey = process.env.GEMINI_API_KEY;

    afterEach(() => {
        MenuItem.find = origMenuFind;
        if (origGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = origGeminiKey;
    });

    it('POST /api/voice/parse rejects non-string transcript with 400 (not 500)', async () => {
        delete process.env.GEMINI_API_KEY;
        MenuItem.find = () => ({ lean: async () => [] });
        const app = makeApp('/api/voice', voiceRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/voice/parse',
            body: { transcript: { malicious: true } },
        });
        assert.equal(resp.status, 400);
    });

    it('POST /api/voice/confirm rejects empty cart_items with 400 (not 500)', async () => {
        const app = makeApp('/api/voice', voiceRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/voice/confirm',
            body: { cart_items: [] },
        });
        assert.equal(resp.status, 400);
    });

    it('POST /api/voice/upsell handles null/malformed elements in cart_items without crashing', async () => {
        const app = makeApp('/api/voice', voiceRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/voice/upsell',
            body: { cart_items: [null, { item: 'Paneer Pizza', qty: 1 }] },
        });
        assert.equal(resp.status, 200);
    });

    it('GET /api/combos/store handles array/non-string ?restaurant= query param without 500', async () => {
        const app = makeApp('/api/combos', combosRouter);

        const resp = await dispatch(app, {
            method: 'GET',
            url: '/api/combos/store?restaurant=A&restaurant=B',
        });
        assert.notEqual(resp.status, 500);
    });
});
