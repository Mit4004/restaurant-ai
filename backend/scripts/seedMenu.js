const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const fs = require('fs');
const MenuItem = require('../models/MenuItem');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/restaurant_ai';

async function seedMenu() {
    try {
        await mongoose.connect(MONGO_URI);
        console.log('Connected to MongoDB');

        const menuPath = path.join(__dirname, '../data/menu.json');

        let menuItems = [];
        if (fs.existsSync(menuPath)) {
            menuItems = JSON.parse(fs.readFileSync(menuPath, 'utf8'));
            console.log(`Found ${menuItems.length} items in menu.json`);
        } else {
            console.log('menu.json not found, nothing to seed.');
            process.exit(0);
        }

        // Clear existing menu items
        await MenuItem.deleteMany({});
        console.log('Cleared existing MenuItem collection');

        // Insert new items
        await MenuItem.insertMany(menuItems);
        console.log('Successfully seeded MenuItem collection with menu.json data');

        mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        console.error('Error seeding menu:', error);
        mongoose.connection.close();
        process.exit(1);
    }
}

seedMenu();
