const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '../.env') });
const mongoose = require('mongoose');
const fs = require('fs');
const MenuItem = require('../models/MenuItem');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/restaurant_ai';
const TARGET_RESTAURANT = process.argv[2] || 'Standard Restaurant';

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

        // Drop legacy global unique index on `id` if it exists from an older schema
        try {
            await MenuItem.collection.dropIndex('id_1');
            console.log('Dropped legacy id_1 index');
        } catch (_) {
            // Index does not exist — safe to ignore
        }

        await MenuItem.syncIndexes();

        // Clear existing menu items for the target restaurant only
        await MenuItem.deleteMany({ restaurantName: TARGET_RESTAURANT });
        console.log(`Cleared existing MenuItem entries for "${TARGET_RESTAURANT}"`);

        const scopedItems = menuItems.map(item => ({
            ...item,
            id: String(item.id),
            restaurantName: TARGET_RESTAURANT
        }));

        // Insert new items
        await MenuItem.insertMany(scopedItems);
        console.log(`Successfully seeded ${scopedItems.length} MenuItem entries for "${TARGET_RESTAURANT}"`);

        await mongoose.connection.close();
        process.exit(0);
    } catch (error) {
        console.error('Error seeding menu:', error);
        await mongoose.connection.close();
        process.exit(1);
    }
}

seedMenu();
