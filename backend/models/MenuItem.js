const mongoose = require('mongoose');

const menuItemSchema = new mongoose.Schema({
    id: {
        type: String,
        required: true
    },
    restaurantName: {
        type: String,
        default: 'Standard Restaurant',
        index: true,
        trim: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    category: {
        type: String,
        required: true,
        enum: ['Pizza', 'Burger', 'Sides', 'Beverage', 'Dessert', 'Starter', 'Pasta', 'Indian'],
        default: 'Pizza'
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    cost: {
        type: Number,
        required: true,
        min: 0
    }
}, {
    timestamps: true
});

menuItemSchema.index({ restaurantName: 1, id: 1 }, { unique: true });

const MenuItem = mongoose.model('MenuItem', menuItemSchema);
module.exports = MenuItem;
