const jwt = require('jsonwebtoken');
const User = require('../models/User');
const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key_restaurant_ai_2024';

async function attachUserFromToken(token) {
    const decoded = jwt.verify(token, JWT_SECRET);
    const reqUser = { ...decoded.user };

    const user = await User.findById(reqUser.id);
    if (user) {
        reqUser.restaurantName = user.restaurantName || 'Standard Restaurant';
        reqUser.role = user.role || reqUser.role;
    } else if (!reqUser.restaurantName) {
        reqUser.restaurantName = 'Standard Restaurant';
    }

    return reqUser;
}

async function requireAuth(req, res, next) {
    const token = req.header('x-auth-token') || req.query?.token;

    if (!token) {
        return res.status(401).json({ error: 'No token, authorization denied' });
    }

    try {
        req.user = await attachUserFromToken(token);
        next();
    } catch (err) {
        res.status(401).json({ error: 'Token is not valid' });
    }
}

function requireAdmin(req, res, next) {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ error: 'Admin access required' });
    }
    next();
}

async function optionalAuth(req, res, next) {
    const token = req.header('x-auth-token') || req.query?.token;
    if (!token) {
        return next();
    }

    try {
        req.user = await attachUserFromToken(token);
    } catch (_) {
        // Invalid or expired token on optional auth — proceed as unauthenticated
    }
    next();
}

module.exports = requireAuth;
module.exports.requireAuth = requireAuth;
module.exports.requireAdmin = requireAdmin;
module.exports.optionalAuth = optionalAuth;
