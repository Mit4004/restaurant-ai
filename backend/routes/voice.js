const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const Fuse = require('fuse.js');

const MenuItem = require('../models/MenuItem');

const DATA_DIR = path.join(__dirname, '..', 'data');

// ── Dynamic Menu Loading ────────────────────────────────────────────────────
async function getMenuItems() {
    try {
        const items = await MenuItem.find({}).lean();
        return items;
    } catch (err) {
        console.error("Error reading menu from DB:", err);
        return [];
    }
}

// ── Hinglish / Hindi keyword mappings ───────────────────────────────────────
const HINGLISH_MAP = {
    'paneer pizza': 'Paneer Pizza',
    'panir pizza': 'Paneer Pizza',
    'veg burger': 'Veg Burger',
    'chicken burger': 'Chicken Burger',
    'cold coffee': 'Cold Coffee',
    'mango lassi': 'Mango Lassi',
    'gulab jamun': 'Gulab Jamun',
    'dal tadka': 'Dal Tadka',
    'butter naan': 'Butter Naan',
    'jeera rice': 'Jeera Rice',
    'paneer tikka': 'Paneer Tikka',
    'chekhna': 'Paneer Tikka',
    'nashta': 'Veg Spring Rolls',
    'meetha': 'Gulab Jamun',
    'chai': 'Mango Lassi',
    'thanda': 'Coke',
    'coke': 'Coke',
    'pepsi': 'Pepsi',
    'lassi': 'Mango Lassi',

    // Gujarati Phonetic Mappings (Gujlish)
    'rotli': 'Butter Naan',
    'shaak': 'Paneer Butter Masala',
    'bhaat': 'Jeera Rice',
    'mithai': 'Gulab Jamun',
    'chhas': 'Masala Buttermilk',
    'chaas': 'Masala Buttermilk',
    'nasto': 'Veg Spring Rolls',
    'panir pizza': 'Paneer Pizza',
    'panir': 'Paneer Tikka',

    // Gujarati Native Script Mappings (for Google Speech-to-Text Gujarati outputs)
    'રોટલી': 'Butter Naan',
    'નાન': 'Butter Naan',
    'શાક': 'Paneer Butter Masala',
    'ભાત': 'Jeera Rice',
    'જીરા રાઇસ': 'Jeera Rice',
    'મીઠાઈ': 'Gulab Jamun',
    'છાશ': 'Masala Buttermilk',
    'નાસ્તો': 'Veg Spring Rolls',
    'પનીર પિઝા': 'Paneer Pizza',
    'પનીર ટીક્કા': 'Paneer Tikka',
    'પનીર': 'Paneer Tikka', // default fallback
    'પીઝા': 'Margherita Pizza', // default generic pizza
    'બર્ગર': 'Veg Burger',
    'કોફી': 'Cold Coffee',
    'લસ્સી': 'Mango Lassi'
};

// ── Ambiguous keywords ────────────────────────────────────────────────────────
const AMBIGUOUS_WORDS = {
    'pizza': ['Margherita Pizza', 'Paneer Pizza', 'Chicken Pizza', 'BBQ Pizza'],
    'burger': ['Veg Burger', 'Chicken Burger', 'Double Patty Burger'],
    'fries': ['Classic Fries', 'Peri Peri Fries'],
    'pasta': ['Pasta Arrabiata', 'White Sauce Pasta'],
    'bread': ['Garlic Bread', 'Cheese Garlic Bread']
};

// ── Modifiers ────────────────────────────────────────────────────────────────
const MODIFIERS = [
    'spicy', 'extra spicy', 'mild', 'less spicy', 'no spice',
    'large', 'medium', 'small', 'regular',
    'extra cheese', 'no cheese',
    'no onion', 'no garlic', 'jain',
    'extra mayo', 'no mayo',
    'cold', 'hot', 'warm', 'ice', 'no ice',
    // Gujarati modifiers (phonetic + script)
    'thodu', 'vadhare', 'tikhu', 'mithu',
    'થોડું', 'વધારે', 'તીખું', 'મીઠું'
];

// ── Number words (EN + HI + GU Phonetic + GU Script) ─────────────────────────
const NUM_WORDS = {
    zero: 0, one: 1, ek: 1, 'એક': 1, two: 2, do: 2, dui: 2, be: 2, 'બે': 2,
    three: 3, teen: 3, tin: 3, tran: 3, 'ત્રણ': 3,
    four: 4, char: 4, 'ચાર': 4, five: 5, panch: 5, paanch: 5, 'પાંચ': 5,
    six: 6, che: 6, chho: 6, 'છ': 6, seven: 7, saat: 7, 'સાત': 7,
    eight: 8, aath: 8, 'આઠ': 8, nine: 9, nau: 9, nav: 9, 'નવ': 9,
    ten: 10, das: 10, 'દસ': 10
};

async function parseTranscript(transcript) {
    const text = transcript.toLowerCase().trim();
    const items = [];
    const ambiguous = [];

    // Dynamically load menu items per-request from MongoDB
    const menuItems = await getMenuItems();

    // Check for ambiguous generic terms first before they get mapped to default fallbacks
    // Only flag as ambiguous if no specific type is mentioned nearby
    for (const [kw, options] of Object.entries(AMBIGUOUS_WORDS)) {
        if (new RegExp(`\\b${kw}s?\\b`, 'i').test(text)) {
            // Check if ANY specific option associated with this keyword is mentioned
            // e.g. if text has "paneer pizza", don't flag "pizza" as ambiguous
            const hasSpecific = options.some(opt => text.includes(opt.toLowerCase()));
            if (!hasSpecific) {
                ambiguous.push({ term: kw, options });
            }
        }
    }

    if (ambiguous.length > 0) {
        return { isAmbiguous: true, ambiguousList: ambiguous };
    }

    // Extract global modifiers (we attach these to all items for simplicity, or specific items if close)
    let globalInstructions = [];
    for (const mod of MODIFIERS) {
        if (text.includes(mod)) {
            globalInstructions.push(mod);
        }
    }
    const instructionsStr = globalInstructions.join(', ');

    // Try Hinglish / Regional native script mappings first
    for (const [kw, itemName] of Object.entries(HINGLISH_MAP)) {
        // `s?` is for english plurals, it won't hurt Gujarati, but we should ensure the regex handles the numbers correctly.
        // For Gujarati script, we want to match optional numeric prefixes.
        const numKeys = Object.keys(NUM_WORDS).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
        const kwEscaped = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const re = new RegExp(`(\\d+|${numKeys})?\\s*${kwEscaped}s?`, 'gi');
        let m;
        while ((m = re.exec(text)) !== null) {
            const qtyRaw = m[1] || '1';
            const qtyLower = qtyRaw.toLowerCase();
            const qty = (NUM_WORDS[qtyLower] !== undefined) ? NUM_WORDS[qtyLower] : (parseInt(qtyRaw) || 1);
            const menuItem = menuItems.find(i => i.name === itemName);
            if (menuItem && !items.some(i => i.item_id === menuItem.id)) {
                items.push({ item_id: menuItem.id, item: menuItem.name, qty, price: menuItem.price, instructions: instructionsStr });
            }
        }
    }

    // Fuzzy match remaining tokens
    if (items.length === 0) {
        const fuse = new Fuse(menuItems, {
            keys: ['name'],
            threshold: 0.35, // Tighter threshold
            includeScore: true,
        });

        // tokenize simple patterns: "<qty> <item>"
        const pattern = /(\d+|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|panch)\s+([a-z\s]{3,30})/gi;
        let m;
        while ((m = pattern.exec(text)) !== null) {
            const qtyRaw = m[1];
            const qtyLower2 = qtyRaw.toLowerCase();
            const qty = (NUM_WORDS[qtyLower2] !== undefined) ? NUM_WORDS[qtyLower2] : (parseInt(qtyRaw) || 1);
            const query = m[2].trim();
            const results = fuse.search(query);
            // Stricter checking to avoid hallucinated additions
            if (results.length > 0 && results[0].score < 0.45) {
                const menuItem = results[0].item;
                if (!items.some(i => i.item_id === menuItem.id)) {
                    items.push({ item_id: menuItem.id, item: menuItem.name, qty, price: menuItem.price, instructions: instructionsStr });
                }
            }
        }
    }

    return { isAmbiguous: false, items };
}

function getUpsells(cartItems) {
    let combos = [];
    try {
        const comboPath = path.join(DATA_DIR, 'combo_rules.json');
        if (fs.existsSync(comboPath)) {
            combos = JSON.parse(fs.readFileSync(comboPath, 'utf8'));
            // Smart Prioritization: Sort by profit uplift %
            combos.sort((a, b) => (b.profit_uplift_pct || 0) - (a.profit_uplift_pct || 0));
        }
    } catch (_) { }

    const cartNames = cartItems.map(i => i.item.toLowerCase());
    const suggestions = [];

    for (const rule of combos) {
        const ants = rule.antecedents.map(a => a.toLowerCase());
        if (ants.some(a => cartNames.includes(a))) {
            const missing = rule.consequents.filter(c => !cartNames.includes(c.toLowerCase()));
            if (missing.length > 0) {
                suggestions.push({
                    message: `Would you like to add ${missing.join(' and ')} to make it a combo? Save ₹${Math.round(rule.original_price - rule.combo_price)}!`,
                    items: missing,
                    combo_price: rule.combo_price,
                    original_price: rule.original_price,
                    savings: Math.round(rule.original_price - rule.combo_price),
                });
                if (suggestions.length >= 2) break;
            }
        }
    }

    // Fallback upsell
    if (suggestions.length === 0) {
        const hasDrink = cartItems.some(i => i.item.toLowerCase().includes('coke') || i.item.toLowerCase().includes('pepsi') || i.item.toLowerCase().includes('lassi'));
        if (!hasDrink) {
            suggestions.push({
                message: "Would you like to add a Coke or Mango Lassi to complete your meal?",
                items: ["Coke", "Mango Lassi"],
                combo_price: 60,
                original_price: 60,
                savings: 0,
            });
        }
    }

    return suggestions;
}

// ── Routes ───────────────────────────────────────────────────────────────────

// POST /api/voice/parse
router.post('/parse', async (req, res) => {
    const { transcript, language } = req.body;
    if (!transcript) return res.status(400).json({ error: 'transcript is required' });

    const result = await parseTranscript(transcript);

    if (result.isAmbiguous) {
        return res.json({
            transcript,
            language: language || 'en',
            status: 'ambiguous',
            message: `Please specify which ${result.ambiguousList[0].term} you'd like.`,
            ambiguous_items: result.ambiguousList
        });
    }

    const items = result.items;
    const totalAmount = items.reduce((sum, i) => sum + i.price * i.qty, 0);

    res.json({
        transcript,
        language: language || 'en',
        recognized_items: items,
        total_amount: totalAmount,
        status: items.length > 0 ? 'success' : 'no_items_found',
        message: items.length > 0
            ? `Recognised ${items.length} item(s) in your order.`
            : 'Could not recognise any menu items. Please try again.',
    });
});

// POST /api/voice/upsell
router.post('/upsell', (req, res) => {
    const { cart_items } = req.body;
    if (!cart_items || !Array.isArray(cart_items)) {
        return res.status(400).json({ error: 'cart_items array required' });
    }
    const suggestions = getUpsells(cart_items);
    res.json({ upsell_suggestions: suggestions });
});

// POST /api/voice/confirm — generate KOT
router.post('/confirm', (req, res) => {
    const { cart_items, table_number, customer_name } = req.body;
    if (!cart_items || !Array.isArray(cart_items)) {
        return res.status(400).json({ error: 'cart_items array required' });
    }

    const orderId = uuidv4().split('-')[0].toUpperCase();
    const kot = {
        kot_id: `KOT-${orderId}`,
        order_id: orderId,
        timestamp: new Date().toISOString(),
        table_number: table_number || 'Takeaway',
        customer_name: customer_name || 'Guest',
        items: cart_items.map(i => ({
            item: i.item,
            qty: i.qty,
            price: i.price,
            subtotal: i.price * i.qty,
            special_instructions: i.instructions || '',
        })),
        subtotal: cart_items.reduce((s, i) => s + i.price * i.qty, 0),
        tax: Math.round(cart_items.reduce((s, i) => s + i.price * i.qty, 0) * 0.05),
        total: Math.round(cart_items.reduce((s, i) => s + i.price * i.qty, 0) * 1.05),
        status: 'CONFIRMED',
        source: 'VOICE_ORDER',
    };

    res.json({ success: true, kot });
});

// GET /api/voice/menu — return full dynamic menu for frontend picker
router.get('/menu', async (req, res) => {
    const items = await getMenuItems();
    res.json(items);
});

module.exports = router;
