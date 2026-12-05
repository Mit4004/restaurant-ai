const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key_restaurant_ai_2024';
const VALID_ROLES = ['user', 'admin'];

// POST /api/auth/register
router.post('/register', async (req, res) => {
    try {
        const { name, email, password, role, restaurantName, inviteCode } = req.body;

        if (typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'Name is required' });
        }
        if (typeof email !== 'string' || !email.trim()) {
            return res.status(400).json({ error: 'Valid email is required' });
        }
        if (typeof password !== 'string' || password.length < 6) {
            return res.status(400).json({ error: 'Password must be at least 6 characters' });
        }

        const resolvedRole = role || 'user';
        if (!VALID_ROLES.includes(resolvedRole)) {
            return res.status(400).json({ error: 'Invalid role. Must be user or admin' });
        }

        if (resolvedRole === 'admin' && process.env.ADMIN_INVITE_CODE) {
            if (inviteCode !== process.env.ADMIN_INVITE_CODE) {
                return res.status(403).json({ error: 'Invalid admin invite code' });
            }
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Check if user exists
        let user = await User.findOne({ email: normalizedEmail });
        if (user) {
            return res.status(400).json({ error: 'User already exists' });
        }

        const resolvedRestaurant =
            typeof restaurantName === 'string' && restaurantName.trim()
                ? restaurantName.trim()
                : 'Standard Restaurant';

        user = new User({
            name: name.trim(),
            email: normalizedEmail,
            password,
            role: resolvedRole,
            restaurantName: resolvedRestaurant
        });

        await user.save();

        // Create JWT
        const payload = {
            user: { id: user.id, role: user.role, name: user.name, restaurantName: user.restaurantName }
        };

        jwt.sign(payload, JWT_SECRET, { expiresIn: '1d' }, (err, token) => {
            if (err) {
                console.error('JWT Sign Error:', err.message);
                return res.status(500).json({ error: 'Server Error' });
            }
            res.json({
                token,
                user: { id: user.id, name: user.name, email: user.email, role: user.role, restaurantName: user.restaurantName }
            });
        });
    } catch (err) {
        if (err.name === 'ValidationError') {
            return res.status(400).json({ error: err.message });
        }
        console.error('Registration Error:', err.message);
        res.status(500).json({ error: 'Server Error' });
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const normalizedEmail = email.trim().toLowerCase();

        // Check existence
        let user = await User.findOne({ email: normalizedEmail });
        if (!user) {
            return res.status(400).json({ error: 'Invalid Credentials' });
        }

        // Check password
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(400).json({ error: 'Invalid Credentials' });
        }

        // Create JWT
        const payload = {
            user: { id: user.id, role: user.role, name: user.name, restaurantName: user.restaurantName }
        };

        jwt.sign(payload, JWT_SECRET, { expiresIn: '1d' }, (err, token) => {
            if (err) {
                console.error('JWT Sign Error:', err.message);
                return res.status(500).json({ error: 'Server Error' });
            }
            res.json({
                token,
                user: { id: user.id, name: user.name, email: user.email, role: user.role, restaurantName: user.restaurantName }
            });
        });
    } catch (err) {
        console.error('Login Error:', err.message);
        res.status(500).json({ error: 'Server Error' });
    }
});

module.exports = router;
