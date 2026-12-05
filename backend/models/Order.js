const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema({
    item_id: {
        type: String,
        default: ''
    },
    item: {
        type: String,
        required: true,
        trim: true
    },
    qty: {
        type: Number,
        required: true,
        min: 1,
        default: 1
    },
    price: {
        type: Number,
        required: true,
        min: 0
    },
    instructions: {
        type: String,
        default: ''
    }
}, { _id: false });

const orderSchema = new mongoose.Schema({
    order_id: {
        type: String,
        required: true,
        unique: true,
        index: true
    },
    kot_id: {
        type: String,
        required: true,
        unique: true
    },
    restaurantName: {
        type: String,
        default: 'Standard Restaurant',
        index: true,
        trim: true
    },
    table_number: {
        type: String,
        default: 'Takeaway',
        trim: true
    },
    customer_name: {
        type: String,
        default: 'Guest',
        trim: true
    },
    source: {
        type: String,
        default: 'POS',
        trim: true
    },
    items: {
        type: [orderItemSchema],
        required: true,
        validate: {
            validator: (v) => Array.isArray(v) && v.length > 0,
            message: 'Order must contain at least one item'
        }
    },
    subtotal: {
        type: Number,
        required: true,
        min: 0
    },
    tax: {
        type: Number,
        required: true,
        min: 0
    },
    total: {
        type: Number,
        required: true,
        min: 0
    },
    status: {
        type: String,
        enum: ['CONFIRMED', 'PREPARING', 'READY', 'SERVED', 'CANCELLED'],
        default: 'CONFIRMED'
    }
}, {
    timestamps: true
});

const Order = mongoose.model('Order', orderSchema);
module.exports = Order;
