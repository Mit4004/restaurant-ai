const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const MenuItem = require('../models/MenuItem');
const User = require('../models/User');
const menuRouter = require('../routes/menu');
const { dispatch } = require('./httpHelper');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key_restaurant_ai_2024';

describe('MenuItem Schema & Restaurant Scoping', () => {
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

    it('MenuItem schema defaults restaurantName to Standard Restaurant and defines compound unique index', () => {
        const doc = new MenuItem({ id: '1', name: 'Paneer Pizza', category: 'Pizza', price: 250, cost: 100 });
        assert.equal(doc.restaurantName, 'Standard Restaurant');

        const indexes = MenuItem.schema.indexes();
        const hasCompoundUnique = indexes.some(([fields, opts]) =>
            fields.restaurantName === 1 && fields.id === 1 && opts.unique === true
        );
        assert.equal(hasCompoundUnique, true);
        assert.notEqual(MenuItem.schema.path('id').options.unique, true);
    });

    it('GET /api/menu scopes by ?restaurant= query param, then req.user.restaurantName, else Standard Restaurant', async () => {
        const capturedQueries = [];
        MenuItem.find = (query) => {
            capturedQueries.push(query);
            return {
                lean: async () => [{ id: '1', name: 'Item', restaurantName: query.restaurantName }],
            };
        };
        User.findById = async () => ({ role: 'user', restaurantName: 'User Bistro' });

        const app = express();
        app.use('/api/menu', menuRouter);

        const userToken = jwt.sign({ user: { id: 'u1', role: 'user', restaurantName: 'User Bistro' } }, JWT_SECRET);

        const r1 = await dispatch(app, { method: 'GET', url: '/api/menu?restaurant=Spice%20Garden' });
        assert.equal(r1.status, 200);

        const r2 = await dispatch(app, {
            method: 'GET',
            url: '/api/menu',
            headers: { 'x-auth-token': userToken },
        });
        assert.equal(r2.status, 200);

        const r3 = await dispatch(app, { method: 'GET', url: '/api/menu' });
        assert.equal(r3.status, 200);

        assert.deepEqual(capturedQueries, [
            { restaurantName: 'Spice Garden' },
            { restaurantName: 'User Bistro' },
            { restaurantName: 'Standard Restaurant' },
        ]);
    });

    it('POST/PUT/DELETE /api/menu enforce requireAuth + requireAdmin and scope to req.user.restaurantName', async () => {
        let savedDoc = null;
        let updateFilter = null;
        let deleteFilter = null;

        MenuItem.find = () => ({ lean: async () => [{ id: '4' }] });
        MenuItem.prototype.save = async function () { savedDoc = this; return this; };
        MenuItem.findOneAndUpdate = async (filter, updates) => {
            updateFilter = filter;
            return { ...filter, ...updates };
        };
        MenuItem.findOneAndDelete = async (filter) => {
            deleteFilter = filter;
            return { ...filter };
        };
        User.findById = async (id) => (
            id === 'admin1'
                ? { role: 'admin', restaurantName: 'Royal Kitchen' }
                : { role: 'user', restaurantName: 'Royal Kitchen' }
        );

        const app = express();
        app.use(express.json());
        app.use('/api/menu', menuRouter);

        const adminToken = jwt.sign({ user: { id: 'admin1', role: 'admin', restaurantName: 'Royal Kitchen' } }, JWT_SECRET);
        const userToken = jwt.sign({ user: { id: 'user1', role: 'user', restaurantName: 'Royal Kitchen' } }, JWT_SECRET);

        // Unauthenticated -> 401
        const unauth = await dispatch(app, {
            method: 'POST',
            url: '/api/menu',
            body: { name: 'Naan', category: 'Indian', price: 50, cost: 15 },
        });
        assert.equal(unauth.status, 401);

        // Customer -> 403
        const nonAdmin = await dispatch(app, {
            method: 'POST',
            url: '/api/menu',
            headers: { 'x-auth-token': userToken },
            body: { name: 'Naan', category: 'Indian', price: 50, cost: 15 },
        });
        assert.equal(nonAdmin.status, 403);

        // Admin POST -> 201 scoped to Royal Kitchen with id '5'
        const created = await dispatch(app, {
            method: 'POST',
            url: '/api/menu',
            headers: { 'x-auth-token': adminToken },
            body: { name: 'Butter Naan', category: 'Indian', price: 55, cost: 18 },
        });
        assert.equal(created.status, 201);
        assert.equal(savedDoc.restaurantName, 'Royal Kitchen');
        assert.equal(savedDoc.id, '5');

        // Admin PUT -> scoped to Royal Kitchen
        const updated = await dispatch(app, {
            method: 'PUT',
            url: '/api/menu/5',
            headers: { 'x-auth-token': adminToken },
            body: { price: 65 },
        });
        assert.equal(updated.status, 200);
        assert.deepEqual(updateFilter, { id: '5', restaurantName: 'Royal Kitchen' });

        // Admin DELETE -> scoped to Royal Kitchen
        const deleted = await dispatch(app, {
            method: 'DELETE',
            url: '/api/menu/5',
            headers: { 'x-auth-token': adminToken },
        });
        assert.equal(deleted.status, 200);
        assert.deepEqual(deleteFilter, { id: '5', restaurantName: 'Royal Kitchen' });
    });
});
