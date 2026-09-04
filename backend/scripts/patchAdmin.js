const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const User = require('../models/User');

const MONGO_URI = process.env.MONGO_URI;

async function updateUser() {
    try {
        await mongoose.connect(MONGO_URI);
        console.log('Connected to MongoDB');

        const user = await User.findOneAndUpdate(
            { email: 'admin@test.com' },
            { restaurantName: "Domino's Pizza" },
            { new: true }
        );

        if (user) {
            console.log(`Successfully updated admin user: ${user.name} now manages ${user.restaurantName}`);
        } else {
            console.log('Admin user admin@test.com not found. Creating one...');
            // In case it was deleted or doesn't exist
            const newUser = new User({
                name: 'Admin Test',
                email: 'admin@test.com',
                password: 'password123',
                role: 'admin',
                restaurantName: "Domino's Pizza"
            });
            await newUser.save();
            console.log('Created new admin user for Domino\'s Pizza');
        }

        mongoose.connection.close();
    } catch (error) {
        console.error('Error:', error);
        process.exit(1);
    }
}

updateUser();
