/**
 * Voice Copilot ML Module
 * NLP intent parser for multilingual restaurant ordering
 * Handles English, Hindi, and Hinglish transcripts
 */

const Fuse = require('fuse.js');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, '..', '..', 'data');

const MenuItem = require('../../models/MenuItem');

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

// ── Hinglish/Hindi keyword mappings ─────────────────────────────────────────
const HINGLISH_MAP = {
    'paneer pizza': 'Paneer Pizza',
    'panir pizza': 'Paneer Pizza',
    'chicken pizza': 'Chicken Pizza',
    'bbq pizza': 'BBQ Pizza',
    'margherita': 'Margherita Pizza',
    'veg burger': 'Veg Burger',
    'chicken burger': 'Chicken Burger',
    'double patty': 'Double Patty Burger',
    'double burger': 'Double Patty Burger',
    'classic fries': 'Classic Fries',
    'peri peri fries': 'Peri Peri Fries',
    'onion rings': 'Onion Rings',
    'cold coffee': 'Cold Coffee',
    'mango lassi': 'Mango Lassi',
    'fresh lime soda': 'Fresh Lime Soda',
    'lime soda': 'Fresh Lime Soda',
    'gulab jamun': 'Gulab Jamun',
    'lava cake': 'Chocolate Lava Cake',
    'chocolate cake': 'Chocolate Lava Cake',
    'ice cream': 'Ice Cream Sundae',
    'sundae': 'Ice Cream Sundae',
    'paneer tikka': 'Paneer Tikka',
    'chicken wings': 'Chicken Wings',
    'spring rolls': 'Veg Spring Rolls',
    'garlic bread': 'Garlic Bread',
    'cheese garlic bread': 'Cheese Garlic Bread',
    'pasta arrabiata': 'Pasta Arrabiata',
    'arrabiata': 'Pasta Arrabiata',
    'white sauce pasta': 'White Sauce Pasta',
    'dal tadka': 'Dal Tadka',
    'dal': 'Dal Tadka',
    'paneer butter masala': 'Paneer Butter Masala',
    'paneer makhani': 'Paneer Butter Masala',
    'butter naan': 'Butter Naan',
    'naan': 'Butter Naan',
    'jeera rice': 'Jeera Rice',
    'veg thali': 'Veg Thali',
    'thali': 'Veg Thali',
    // Hinglish shortcuts
    'coke': 'Coke',
    'cola': 'Coke',
    'pepsi': 'Pepsi',
    'lassi': 'Mango Lassi',
    'coffee': 'Cold Coffee',
    'chai': 'Mango Lassi',
    'thanda': 'Coke',
    'meetha': 'Gulab Jamun',
    'nashta': 'Veg Spring Rolls',
    'tikka': 'Paneer Tikka',
    'wings': 'Chicken Wings',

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

// ── Number word dictionary (EN + HI + GU Phonetic + GU Script) ───────────────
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
    const found = new Map(); // item_id → {item, qty, price}

    // Load dynamically
    const menuItems = await getMenuItems();

    // Sort keywords longest-first to avoid partial matches
    const keywords = Object.keys(HINGLISH_MAP).sort((a, b) => b.length - a.length);
    const numPattern = `(\\d+|${Object.keys(NUM_WORDS).join('|')})?`;

    for (const kw of keywords) {
        const re = new RegExp(`${numPattern}\\s*${kw.replace(/[-()]/g, '\\$&')}s?`, 'gi');
        let m;
        while ((m = re.exec(text)) !== null) {
            const itemName = HINGLISH_MAP[kw];
            const menuItem = menuItems.find(i => i.name === itemName);
            if (!menuItem) continue;
            if (found.has(menuItem.id)) continue; // avoid duplicates from multi-keyword match

            const qtyRaw = (m[1] || '1').toLowerCase();
            const qty = NUM_WORDS[qtyRaw] !== undefined ? NUM_WORDS[qtyRaw] : (parseInt(qtyRaw) || 1);
            found.set(menuItem.id, { item_id: menuItem.id, item: menuItem.name, qty, price: menuItem.price });
        }
    }

    // 3. Fallback to Fuzzy Matching for remaining tokens
    const textTokens = Array.from(found.entries()).reduce((acc, [id, data]) => {
        // remove matched keywords from text to avoid double counting
        const re = new RegExp(`(\\d+|${Object.keys(NUM_WORDS).join('|')})?\\s*${data.item}`, 'gi');
        return acc.replace(re, '');
    }, text);

    // Initialize fuse dynamically
    const fuse = new Fuse(menuItems, {
        keys: ['name'],
        threshold: 0.35,  // Tighter threshold to prevent false positives
        includeScore: true,
        minMatchCharLength: 3,
    });

    // Simple patterns: "<qty> <item_name>"
    const pattern = /(\d+|one|two|three|four|five|six|seven|eight|nine|ten|ek|do|teen|char|panch)\s+([a-z\s]{3,30})/gi;
    let m;
    while ((m = pattern.exec(text)) !== null) {
        const qtyRaw = m[1];
        const qtyLower2 = qtyRaw.toLowerCase();
        const qty = (NUM_WORDS[qtyLower2] !== undefined) ? NUM_WORDS[qtyLower2] : (parseInt(qtyRaw) || 1);
        const query = m[2].trim();
        const results = fuse.search(query);
        // Stricter check
        if (results.length > 0 && results[0].score < 0.45) {
            const menuItem = results[0].item;
            if (!found.has(menuItem.id)) { // Use 'found' map as per original logic
                found.set(menuItem.id, {
                    item_id: menuItem.id,
                    item: menuItem.name,
                    qty,
                    price: menuItem.price,
                    // instructions: instructionsStr // instructionsStr is not defined in this scope
                });
            }
        }
    }

    return Array.from(found.values());
}

/**
 * Detect intent from transcript.
 * Returns: 'order' | 'cancel' | 'confirm' | 'modify' | 'unknown'
 */
function detectIntent(transcript) {
    const t = transcript.toLowerCase();
    if (/\b(cancel|remove|delete|cancel order)\b/.test(t)) return 'cancel';
    if (/\b(confirm|yes|okay|ok|place|send|finalize)\b/.test(t)) return 'confirm';
    if (/\b(change|modify|update|replace|instead)\b/.test(t)) return 'modify';
    if (/\b(want|order|give|add|need|like|get|do|ek|two|teen)\b/.test(t)) return 'order';
    return 'unknown';
}

/**
 * Get upsell suggestions based on cart items and combo rules.
 */
function getUpsellSuggestions(cartItems, comboRulesPath) {
    let combos = [];
    try {
        if (fs.existsSync(comboRulesPath)) {
            combos = JSON.parse(fs.readFileSync(comboRulesPath, 'utf8'));
        }
    } catch (_) { }

    const cartNames = cartItems.map(i => i.item.toLowerCase());
    const suggestions = [];

    for (const rule of combos.slice(0, 20)) {
        const ants = rule.antecedents.map(a => a.toLowerCase());
        if (ants.some(a => cartNames.includes(a))) {
            const missing = rule.consequents.filter(c => !cartNames.includes(c.toLowerCase()));
            if (missing.length > 0 && suggestions.length < 3) {
                suggestions.push({
                    message: `Would you like to add ${missing.join(' and ')} to make it a combo? Save ₹${Math.round(rule.original_price - rule.combo_price)}!`,
                    items: missing,
                    combo_price: rule.combo_price,
                    original_price: rule.original_price,
                    savings: Math.round(rule.original_price - rule.combo_price),
                    profit_uplift_pct: rule.profit_uplift_pct,
                });
            }
        }
    }

    // Fallback: suggest a drink if none in cart
    if (suggestions.length === 0) {
        const hasDrink = cartItems.some(i =>
            ['coke', 'pepsi', 'lassi', 'coffee', 'soda'].some(d => i.item.toLowerCase().includes(d))
        );
        if (!hasDrink) {
            suggestions.push({
                message: 'Would you like to add Coke or Mango Lassi to complete your meal?',
                items: ['Coke', 'Mango Lassi'],
                combo_price: 60, original_price: 60, savings: 0,
            });
        }
        // Suggest a dessert if no dessert
        const hasDessert = cartItems.some(i => {
            // we rely on frontend checking or a known list since getMenuItems is async
            return ['Gulab Jamun', 'Chocolate Lava Cake'].includes(i.item);
        });
        if (!hasDessert && suggestions.length < 2) {
            suggestions.push({
                message: 'Complete your meal with a Gulab Jamun or Chocolate Lava Cake!',
                items: ['Gulab Jamun', 'Chocolate Lava Cake'],
                combo_price: 79, original_price: 79, savings: 0,
            });
        }
    }

    return suggestions;
}

/**
 * Build a KOT (Kitchen Order Ticket) JSON from confirmed cart.
 */
function buildKOT(cartItems, meta = {}) {
    const subtotal = cartItems.reduce((s, i) => s + i.price * i.qty, 0);
    const tax = Math.round(subtotal * 0.05);
    const orderId = Math.random().toString(36).slice(2, 8).toUpperCase();
    return {
        kot_id: `KOT-${orderId}`,
        order_id: orderId,
        timestamp: new Date().toISOString(),
        table_number: meta.table_number || 'Takeaway',
        customer_name: meta.customer_name || 'Guest',
        items: cartItems.map(i => ({
            item: i.item,
            qty: i.qty,
            price: i.price,
            subtotal: i.price * i.qty,
            special_instructions: i.instructions || '',
        })),
        subtotal,
        tax,
        total: subtotal + tax,
        status: 'CONFIRMED',
        source: 'VOICE_ORDER',
        printed_at: new Date().toISOString(),
    };
}

module.exports = {
    parseTranscript,
    detectIntent,
    getUpsellSuggestions,
    buildKOT
};