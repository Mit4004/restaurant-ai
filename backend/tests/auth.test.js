const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const jwt = require('jsonwebtoken');

const User = require('../models/User');
const authMiddleware = require('../middleware/auth');
const { requireAuth, requireAdmin, optionalAuth } = authMiddleware;
const authRouter = require('../routes/auth');
const { dispatch } = require('./httpHelper');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key_restaurant_ai_2024';

function makeMockRes() {
    const res = {
        statusCode: 200,
        body: null,
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(data) {
            this.body = data;
            return this;
        },
        send(data) {
            this.body = data;
            return this;
        },
    };
    return res;
}

describe('Auth Middleware & RBAC', () => {
    const origFindById = User.findById;

    afterEach(() => {
        User.findById = origFindById;
    });

    it('exports requireAuth as default and named export', () => {
        assert.equal(typeof authMiddleware, 'function');
        assert.equal(authMiddleware, requireAuth);
        assert.equal(typeof requireAdmin, 'function');
        assert.equal(typeof optionalAuth, 'function');
    });

    it('requireAuth returns 401 when token is missing', async () => {
        const req = { header: () => undefined, query: {} };
        const res = makeMockRes();
        let nextCalled = false;

        await requireAuth(req, res, () => { nextCalled = true; });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 401);
    });

    it('requireAuth returns 401 when token is invalid', async () => {
        const req = { header: () => 'invalid.jwt.token', query: {} };
        const res = makeMockRes();
        let nextCalled = false;

        await requireAuth(req, res, () => { nextCalled = true; });
        assert.equal(nextCalled, false);
        assert.equal(res.statusCode, 401);
    });

    it('requireAuth accepts x-auth-token header and ?token= query param', async () => {
        User.findById = async (id) => ({
            _id: id,
            role: 'admin',
            restaurantName: 'Spice Villa',
        });

        const token = jwt.sign(
            { user: { id: 'u1', role: 'admin', restaurantName: 'Spice Villa' } },
            JWT_SECRET
        );

        const reqHeader = { header: (k) => (k === 'x-auth-token' ? token : undefined), query: {} };
        const resHeader = makeMockRes();
        let nextHeader = false;
        await requireAuth(reqHeader, resHeader, () => { nextHeader = true; });
        assert.equal(nextHeader, true);
        assert.equal(reqHeader.user.restaurantName, 'Spice Villa');
        assert.equal(reqHeader.user.role, 'admin');

        const reqQuery = { header: () => undefined, query: { token } };
        const resQuery = makeMockRes();
        let nextQuery = false;
        await requireAuth(reqQuery, resQuery, () => { nextQuery = true; });
        assert.equal(nextQuery, true);
        assert.equal(reqQuery.user.id, 'u1');
    });

    it('requireAdmin returns 403 for non-admin or missing user, and passes for admin', () => {
        const resMissing = makeMockRes();
        let nextMissing = false;
        requireAdmin({}, resMissing, () => { nextMissing = true; });
        assert.equal(nextMissing, false);
        assert.equal(resMissing.statusCode, 403);

        const resCustomer = makeMockRes();
        let nextCustomer = false;
        requireAdmin({ user: { id: 'u2', role: 'user' } }, resCustomer, () => { nextCustomer = true; });
        assert.equal(nextCustomer, false);
        assert.equal(resCustomer.statusCode, 403);

        const resAdmin = makeMockRes();
        let nextAdmin = false;
        requireAdmin({ user: { id: 'u1', role: 'admin' } }, resAdmin, () => { nextAdmin = true; });
        assert.equal(nextAdmin, true);
    });

    it('optionalAuth proceeds without req.user when no/invalid token, attaches user when valid', async () => {
        User.findById = async () => ({ role: 'user', restaurantName: 'Cafe Aroma' });

        const reqNoToken = { header: () => undefined, query: {} };
        let calledNoToken = false;
        await optionalAuth(reqNoToken, makeMockRes(), () => { calledNoToken = true; });
        assert.equal(calledNoToken, true);
        assert.equal(reqNoToken.user, undefined);

        const reqBadToken = { header: () => 'bad.token', query: {} };
        let calledBadToken = false;
        await optionalAuth(reqBadToken, makeMockRes(), () => { calledBadToken = true; });
        assert.equal(calledBadToken, true);
        assert.equal(reqBadToken.user, undefined);

        const token = jwt.sign({ user: { id: 'u3', role: 'user' } }, JWT_SECRET);
        const reqValid = { header: () => token, query: {} };
        let calledValid = false;
        await optionalAuth(reqValid, makeMockRes(), () => { calledValid = true; });
        assert.equal(calledValid, true);
        assert.equal(reqValid.user.restaurantName, 'Cafe Aroma');
    });
});

describe('Auth /register Admin Invite Code Gate', () => {
    const origInviteCode = process.env.ADMIN_INVITE_CODE;
    const origFindOne = User.findOne;
    const origSave = User.prototype.save;

    beforeEach(() => {
        process.env.ADMIN_INVITE_CODE = 'SECRET-ADMIN-2026';
        User.findOne = async () => null;
        User.prototype.save = async function () { return this; };
    });

    afterEach(() => {
        if (origInviteCode === undefined) delete process.env.ADMIN_INVITE_CODE;
        else process.env.ADMIN_INVITE_CODE = origInviteCode;
        User.findOne = origFindOne;
        User.prototype.save = origSave;
    });

    it('rejects admin registration with wrong or missing inviteCode (403)', async () => {
        const app = express();
        app.use(express.json());
        app.use('/api/auth', authRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/auth/register',
            body: {
                name: 'Owner',
                email: 'owner@test.com',
                password: 'password123',
                role: 'admin',
                restaurantName: 'Royal Kitchen',
                inviteCode: 'WRONG-CODE',
            },
        });
        assert.equal(resp.status, 403);
        const data = await resp.json();
        assert.match(data.error, /invite code/i);
    });

    it('allows admin registration with valid inviteCode and includes restaurantName in JWT', async () => {
        const app = express();
        app.use(express.json());
        app.use('/api/auth', authRouter);

        const resp = await dispatch(app, {
            method: 'POST',
            url: '/api/auth/register',
            body: {
                name: 'Owner',
                email: 'owner@test.com',
                password: 'password123',
                role: 'admin',
                restaurantName: 'Royal Kitchen',
                inviteCode: 'SECRET-ADMIN-2026',
            },
        });
        assert.equal(resp.status, 200);
        const data = await resp.json();
        assert.ok(data.token);
        assert.equal(data.user.restaurantName, 'Royal Kitchen');
        assert.equal(data.user.role, 'admin');

        const decoded = jwt.verify(data.token, JWT_SECRET);
        assert.equal(decoded.user.restaurantName, 'Royal Kitchen');
    });
});
