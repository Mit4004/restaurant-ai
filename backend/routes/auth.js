const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const JWT_SECRET = process.env.JWT_SECRET || 'fallback_secret_key_restaurant_ai_2024';

// POST /api/auth/register
router.post('/register', async (req, res) => {
    try {
        const { name, email, password, role, restaurantName } = req.body;

        // Check if user exists
        let user = await User.findOne({ email });
        if (user) {
            return res.status(400).json({ error: 'User already exists' });
        }

        // Create new user (role defaults to 'user' unless admin explicitly passes it, useful for seeding)
        user = new User({
            name,
            email,
            password,
            role: role || 'user',
            restaurantName: restaurantName || 'Standard Restaurant'
        });

        await user.save();

        // Create JWT
        const payload = {
            user: { id: user.id, role: user.role, name: user.name }
        };

        jwt.sign(payload, JWT_SECRET, { expiresIn: '1d' }, (err, token) => {
            if (err) throw err;
            res.json({
                token,
                user: { id: user.id, name: user.name, email: user.email, role: user.role, restaurantName: user.restaurantName }
            });
        });
    } catch (err) {
        console.error('Registration Error:', err.message);
        res.status(500).send('Server Error');
    }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        // Check existence
        let user = await User.findOne({ email });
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
            user: { id: user.id, role: user.role, name: user.name }
        };

        jwt.sign(payload, JWT_SECRET, { expiresIn: '1d' }, (err, token) => {
            if (err) throw err;
            res.json({
                token,
                user: { id: user.id, name: user.name, email: user.email, role: user.role, restaurantName: user.restaurantName }
            });
        });
    } catch (err) {
        console.error('Login Error:', err.message);
        res.status(500).send('Server Error');
    }
});

module.exports = router;
