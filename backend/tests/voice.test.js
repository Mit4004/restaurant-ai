const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');

const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const voiceRouter = require('../routes/voice');
const { dispatch } = require('./httpHelper');

const SAMPLE_MENU = [
    { id: '1', name: 'Margherita Pizza', category: 'Pizza', price: 220, cost: 80 },
    { id: '2', name: 'Paneer Pizza', category: 'Pizza', price: 280, cost: 110 },
    { id: '3', name: 'Chicken Pizza', category: 'Pizza', price: 320, cost: 130 },
    { id: '4', name: 'Paneer Tikka', category: 'Starter', price: 240, cost: 90 },
    { id: '5', name: 'Mango Lassi', category: 'Beverage', price: 90, cost: 30 },
    { id: '6', name: 'Coke', category: 'Beverage', price: 60, cost: 20 },
    { id: '7', name: 'Cold Coffee', category: 'Beverage', price: 110, cost: 35 },
    { id: '8', name: 'Veg Burger', category: 'Burger', price: 140, cost: 50 },
];

describe('Voice Parser (Local NLP + Route Contracts)', () => {
    const origMenuFind = MenuItem.find;
    const origOrderSave = Order.prototype.save;
    const origGeminiKey = process.env.GEMINI_API_KEY;

    afterEach(() => {
        MenuItem.find = origMenuFind;
        Order.prototype.save = origOrderSave;
        if (origGeminiKey === undefined) delete process.env.GEMINI_API_KEY;
        else process.env.GEMINI_API_KEY = origGeminiKey;
    });

    it('parses Hinglish multi-item order with quantities', () => {
        const res = voiceRouter.parseWithLocalNLP('Do paneer tikka aur ek mango lassi', SAMPLE_MENU);
        assert.equal(res.intent, 'add');
        assert.equal(res.isAmbiguous, false);
        assert.equal(res.items.length, 2);
        assert.deepEqual(
            res.items.map(i => ({ item: i.item, qty: i.qty })),
            [
                { item: 'Paneer Tikka', qty: 2 },
                { item: 'Mango Lassi', qty: 1 },
            ]
        );
    });

    it('parses numberless items split by conjunctions and commas', () => {
        const res = voiceRouter.parseWithLocalNLP('paneer pizza and coke, veg burger', SAMPLE_MENU);
        assert.equal(res.intent, 'add');
        assert.equal(res.items.length, 3);
        assert.deepEqual(
            res.items.map(i => ({ item: i.item, qty: i.qty })),
            [
                { item: 'Paneer Pizza', qty: 1 },
                { item: 'Coke', qty: 1 },
                { item: 'Veg Burger', qty: 1 },
            ]
        );
    });

    it('runs Fuse.js fallback on unmatched clauses even when Hinglish matched an earlier clause', () => {
        // "thanda" -> Coke via HINGLISH_MAP; "margherita piza" -> Margherita Pizza via Fuse.js
        const res = voiceRouter.parseWithLocalNLP('ek thanda aur ek margherita piza', SAMPLE_MENU);
        assert.equal(res.intent, 'add');
        assert.equal(res.items.length, 2);
        assert.equal(res.items[0].item, 'Coke');
        assert.equal(res.items[1].item, 'Margherita Pizza');
    });

    it('attaches per-clause modifiers without stripping item names like Cold Coffee', () => {
        const res = voiceRouter.parseWithLocalNLP(
            'ek cold coffee no ice aur ek paneer pizza extra spicy',
            SAMPLE_MENU
        );
        assert.equal(res.intent, 'add');
        assert.equal(res.items.length, 2);
        assert.equal(res.items[0].item, 'Cold Coffee');
        assert.equal(res.items[0].instructions, 'no ice');
        assert.equal(res.items[1].item, 'Paneer Pizza');
        assert.equal(res.items[1].instructions, 'extra spicy');
    });

    it('detects ambiguous generic item requests', () => {
        const res = voiceRouter.parseWithLocalNLP('ek pizza chahiye', SAMPLE_MENU);
        assert.equal(res.intent, 'ambiguous');
        assert.equal(res.isAmbiguous, true);
        assert.ok(res.ambiguous.some(a => a.term === 'pizza' && a.options.length > 1));
    });

    it('detects remove, update_qty, and confirm intents', () => {
        const rem = voiceRouter.parseWithLocalNLP('remove coke', SAMPLE_MENU);
        assert.equal(rem.intent, 'remove');
        assert.equal(rem.items[0].item, 'Coke');

        const upd = voiceRouter.parseWithLocalNLP('update paneer pizza to 3', SAMPLE_MENU);
        assert.equal(upd.intent, 'update_qty');
        assert.equal(upd.items[0].item, 'Paneer Pizza');
        assert.equal(upd.items[0].qty, 3);

        const conf = voiceRouter.parseWithLocalNLP('confirm order', SAMPLE_MENU);
        assert.equal(conf.intent, 'confirm');
        assert.equal(conf.items.length, 0);
    });

    it('POST /api/voice/parse scopes menu by req.body.restaurant and falls back to local NLP without Gemini key', async () => {
        delete process.env.GEMINI_API_KEY;
        let capturedQuery = null;
        MenuItem.find = (q) => {
            capturedQuery = q;
            return { lean: async () => SAMPLE_MENU };
        };

        const app = express();
        app.use(express.json());
        app.use('/api/voice', voiceRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/voice/parse',
            body: {
                transcript: 'two paneer pizza',
                language: 'en',
                restaurant: 'Spice Villa',
            },
        });
        assert.equal(resp.status, 200);
        const data = await resp.json();
        assert.equal(data.parser, 'local');
        assert.equal(data.intent, 'add');
        assert.equal(data.recognized_items[0].item, 'Paneer Pizza');
        assert.equal(data.recognized_items[0].qty, 2);

        assert.deepEqual(capturedQuery, { restaurantName: 'Spice Villa' });
    });

    it('POST /api/voice/confirm persists Order + KOT and returns unified payload', async () => {
        Order.prototype.save = async function () { return this; };

        const app = express();
        app.use(express.json());
        app.use('/api/voice', voiceRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/voice/confirm',
            body: {
                cart_items: [{ item_id: '2', item: 'Paneer Pizza', qty: 1, price: 280 }],
                table_number: 'T-02',
                customer_name: 'Riya',
                restaurantName: 'Spice Villa',
            },
        });
        assert.equal(resp.status, 200);
        const data = await resp.json();
        assert.equal(data.success, true);
        assert.ok(data.order.order_id.startsWith('ORD-'));
        assert.equal(data.kot.kot_id, data.order.kot_id);
        assert.equal(data.order.restaurantName, 'Spice Villa');
    });
});
