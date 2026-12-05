const express = require('express');
const router = express.Router();
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const Fuse = require('fuse.js');

const MenuItem = require('../models/MenuItem');
const Order = require('../models/Order');
const authMiddleware = require('../middleware/auth');

const optionalAuth = authMiddleware.optionalAuth || ((req, res, next) => next());

const DATA_DIR = path.join(__dirname, '..', 'data');

// Cache combo_rules.json in memory
let cachedComboRules = null;
function getComboRules() {
    if (cachedComboRules) return cachedComboRules;
    try {
        const comboPath = path.join(DATA_DIR, 'combo_rules.json');
        if (fs.existsSync(comboPath)) {
            const parsed = JSON.parse(fs.readFileSync(comboPath, 'utf8'));
            cachedComboRules = [...parsed].sort((a, b) => (b.profit_uplift_pct || 0) - (a.profit_uplift_pct || 0));
            return cachedComboRules;
        }
    } catch (err) {
        console.error('Error loading combo_rules.json:', err.message);
    }
    return [];
}

// ── Dynamic Menu Loading ────────────────────────────────────────────────────
function resolveRestaurantName(req) {
    const raw = req.query?.restaurant || req.body?.restaurantName || req.body?.restaurant || req.user?.restaurantName || '';
    return (typeof raw === 'string' ? raw.trim() : '') || 'Standard Restaurant';
}

async function getMenuItems(restaurantName = 'Standard Restaurant') {
    try {
        const target = (typeof restaurantName === 'string' ? restaurantName.trim() : '') || 'Standard Restaurant';
        let items = await MenuItem.find({ restaurantName: target }).lean();
        if (items.length === 0 && target === 'Standard Restaurant') {
            items = await MenuItem.find({ restaurantName: { $exists: false } }).lean();
        }
        const seenIds = new Set();
        return items.filter(item => {
            const key = item.id || String(item._id);
            if (seenIds.has(key)) return false;
            seenIds.add(key);
            return true;
        });
    } catch (err) {
        console.error('Error reading menu from DB:', err.message);
        return [];
    }
}

// ── Hinglish / Hindi / Gujarati keyword mappings ────────────────────────────
const HINGLISH_MAP = {
    'paneer pizza': 'Paneer Pizza',
    'panir pizza': 'Paneer Pizza',
    'chicken pizza': 'Chicken Pizza',
    'margherita pizza': 'Margherita Pizza',
    'bbq pizza': 'BBQ Pizza',
    'veg burger': 'Veg Burger',
    'chicken burger': 'Chicken Burger',
    'double patty burger': 'Double Patty Burger',
    'cold coffee': 'Cold Coffee',
    'mango lassi': 'Mango Lassi',
    'gulab jamun': 'Gulab Jamun',
    'dal tadka': 'Dal Tadka',
    'butter naan': 'Butter Naan',
    'jeera rice': 'Jeera Rice',
    'paneer tikka': 'Paneer Tikka',
    'paneer butter masala': 'Paneer Butter Masala',
    'masala buttermilk': 'Masala Buttermilk',
    'veg spring rolls': 'Veg Spring Rolls',
    'garlic bread': 'Garlic Bread',
    'cheese garlic bread': 'Cheese Garlic Bread',
    'classic fries': 'Classic Fries',
    'peri peri fries': 'Peri Peri Fries',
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
    'પનીર': 'Paneer Tikka',
    'પીઝા': 'Margherita Pizza',
    'બર્ગર': 'Veg Burger',
    'કોફી': 'Cold Coffee',
    'લસ્સી': 'Mango Lassi',

    // Devanagari Hindi Mappings
    'बटर नान': 'Butter Naan',
    'रोटी': 'Butter Naan',
    'नान': 'Butter Naan',
    'दाल तड़का': 'Dal Tadka',
    'दाल मखनी': 'Dal Tadka',
    'जीरा राइस': 'Jeera Rice',
    'पनीर टिक्का': 'Paneer Tikka',
    'पनीर पिज्जा': 'Paneer Pizza',
    'पनीर पिज़्ज़ा': 'Paneer Pizza',
    'पनीर बटर मसाला': 'Paneer Butter Masala',
    'पनीर': 'Paneer Tikka',
    'गुलाब जामुन': 'Gulab Jamun',
    'वेज बर्गर': 'Veg Burger',
    'चिकन बर्गर': 'Chicken Burger',
    'कोल्ड कॉफी': 'Cold Coffee',
    'मैंगो लस्सी': 'Mango Lassi',
    'लस्सी': 'Mango Lassi',
    'कोक': 'Coke',
    'पेप्सी': 'Pepsi',
    'गार्लिक ब्रेड': 'Garlic Bread',
    'फ्राइज': 'Classic Fries',
    'मसाला छाछ': 'Masala Buttermilk',
    'छाछ': 'Masala Buttermilk',
    'वेज स्प्रिंग रोल्स': 'Veg Spring Rolls',
    'पिज्जा': 'Margherita Pizza',
    'पिज़्ज़ा': 'Margherita Pizza',
    'बर्गर': 'Veg Burger',
};

// Sort longest keys first so multi-word phrases match before single words
const SORTED_HINGLISH_ENTRIES = Object.entries(HINGLISH_MAP).sort((a, b) => b[0].length - a[0].length);

// ── Ambiguous keywords ──────────────────────────────────────────────────────
const AMBIGUOUS_WORDS = {
    'pizza': ['Margherita Pizza', 'Paneer Pizza', 'Chicken Pizza', 'BBQ Pizza'],
    'burger': ['Veg Burger', 'Chicken Burger', 'Double Patty Burger'],
    'fries': ['Classic Fries', 'Peri Peri Fries'],
    'pasta': ['Pasta Arrabiata', 'White Sauce Pasta'],
    'bread': ['Garlic Bread', 'Cheese Garlic Bread'],
};

// ── Modifiers ───────────────────────────────────────────────────────────────
const MODIFIERS = [
    'extra spicy', 'less spicy', 'no spice', 'spicy', 'mild',
    'extra cheese', 'no cheese', 'no onion', 'no garlic', 'jain',
    'extra mayo', 'no mayo', 'no ice', 'ice',
    'large', 'medium', 'small', 'regular',
    'cold', 'hot', 'warm',
    // Gujarati modifiers (phonetic + script)
    'thodu', 'vadhare', 'tikhu', 'mithu',
    'થોડું', 'વધારે', 'તીખું', 'મીઠું',
];

// ── Number words (EN + HI + Devanagari + GU Phonetic + GU Script) ───────────
const NUM_WORDS = {
    zero: 0, one: 1, ek: 1, 'एक': 1, 'એક': 1,
    two: 2, do: 2, dui: 2, be: 2, 'दो': 2, 'બે': 2,
    three: 3, teen: 3, tin: 3, tran: 3, 'तीन': 3, 'ત્રણ': 3,
    four: 4, char: 4, 'चार': 4, 'ચાર': 4,
    five: 5, panch: 5, paanch: 5, 'पांच': 5, 'पाँच': 5, 'પાંચ': 5,
    six: 6, che: 6, chho: 6, 'छह': 6, 'छ': 6, 'છ': 6,
    seven: 7, saat: 7, 'सात': 7, 'સાત': 7,
    eight: 8, aath: 8, 'आठ': 8, 'આઠ': 8,
    nine: 9, nau: 9, nav: 9, 'नौ': 9, 'નવ': 9,
    ten: 10, das: 10, 'दस': 10, 'દસ': 10,
};

const VALID_INTENTS = new Set(['add', 'remove', 'update_qty', 'confirm', 'ambiguous', 'unknown']);

function escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isAscii(str) {
    return /^[\x00-\x7F]+$/.test(str);
}

// ── Local NLP Fallback Parser ───────────────────────────────────────────────
function parseWithLocalNLP(transcript, menuItems = [], _cart = []) {
    const text = (typeof transcript === 'string' ? transcript : '').toLowerCase().trim();
    if (!text) {
        return { intent: 'unknown', isAmbiguous: false, items: [], ambiguous: [] };
    }

    const confirmRe = /\b(confirm(\s+order)?|place\s+order|checkout|finalize|finalise|book\s+order|that'?s\s+all|thats\s+all|bas\s+itna\s+hi|order\s+confirm)\b/i;
    const removeRe = /\b(remove|delete|cancel|drop|hatado|hata\s*do|nikal\s*do|nikalo|minus)\b/i;
    const updateRe = /\b(update|change|make\s+it|set|kar\s*do|kardo)\b/i;

    const isRemove = removeRe.test(text);
    const hasNumber = /\b\d+\b/.test(text) || Object.keys(NUM_WORDS).some(w =>
        isAscii(w) ? new RegExp(`\\b${escapeRegex(w)}\\b`, 'i').test(text) : text.includes(w)
    );
    const isUpdateQty = !isRemove && updateRe.test(text) && hasNumber;

    // Check ambiguity for generic terms before Fuse.js guesses a specific variant
    if (!isRemove && !isUpdateQty && !confirmRe.test(text)) {
        const ambiguous = [];
        for (const [kw, options] of Object.entries(AMBIGUOUS_WORDS)) {
            if (new RegExp(`\\b${escapeRegex(kw)}s?\\b`, 'i').test(text)) {
                const hasSpecificOption = options.some(opt => text.includes(opt.toLowerCase()));
                const hasSpecificMenu = menuItems.some(m =>
                    m.name.toLowerCase().includes(kw) && text.includes(m.name.toLowerCase())
                );
                const hasSpecificHinglish = Object.keys(HINGLISH_MAP).some(hk =>
                    hk.includes(kw) && hk !== kw && text.includes(hk)
                );
                if (!hasSpecificOption && !hasSpecificMenu && !hasSpecificHinglish) {
                    ambiguous.push({ term: kw, options });
                }
            }
        }
        if (ambiguous.length > 0) {
            return {
                intent: 'ambiguous',
                isAmbiguous: true,
                items: [],
                ambiguous,
                ambiguousList: ambiguous,
            };
        }
    }

    // Split on commas, "and", "aur", "ane", "plus", "&", Hindi "और", Gujarati "અને"
    const rawClauses = text
        .split(/,|\s+(?:and|aur|ane|plus|और|અને)\s+|&/i)
        .map(c => c.trim())
        .filter(Boolean);

    const fuse = new Fuse(menuItems, {
        keys: ['name'],
        threshold: 0.4,
        includeScore: true,
    });

    const numKeysPattern = Object.keys(NUM_WORDS).map(escapeRegex).join('|');
    const qtyTokenRe = new RegExp(`(?:^|\\s)(\\d+|${numKeysPattern})(?=\\s|$)`, 'i');
    const fillerRe = /\b(add|give\s+me|get\s+me|i\s+want|want|please|pls|order|remove|delete|cancel|drop|update|change|set|make\s+it|to|qty|quantity|hatado|hata\s*do|nikal\s*do|nikalo|kar\s*do|kardo|mujhe|chahiye|de\s*do|dedo|aapo|laavo|bhai|yaar|with|for|a|an|the)\b/gi;

    const items = [];
    const addOrMergeItem = (menuItem, qty, instructions) => {
        const existing = items.find(i => i.item_id === menuItem.id);
        if (existing) {
            existing.qty += qty;
            if (instructions && !existing.instructions.includes(instructions)) {
                existing.instructions = existing.instructions
                    ? `${existing.instructions}, ${instructions}`
                    : instructions;
            }
        } else {
            items.push({
                item_id: menuItem.id,
                item: menuItem.name,
                qty,
                price: menuItem.price,
                instructions: instructions || '',
            });
        }
    };

    for (const clause of rawClauses) {
        let working = clause;

        // 1. Extract per-clause modifiers (skip if modifier is part of a menu/Hinglish item name like "cold coffee")
        const clauseModifiers = [];
        for (const mod of MODIFIERS) {
            const modRe = isAscii(mod)
                ? new RegExp(`\\b${escapeRegex(mod)}\\b`, 'i')
                : new RegExp(escapeRegex(mod), 'i');
            if (modRe.test(working)) {
                const partOfMenuItem = menuItems.some(m => {
                    const mLower = m.name.toLowerCase();
                    return mLower.includes(mod) && mLower !== mod && working.includes(mLower);
                });
                const partOfHinglish = SORTED_HINGLISH_ENTRIES.some(([hk]) =>
                    hk.includes(mod) && hk !== mod && working.includes(hk)
                );
                if (!partOfMenuItem && !partOfHinglish) {
                    clauseModifiers.push(mod);
                    working = working.replace(modRe, ' ').replace(/\s+/g, ' ').trim();
                }
            }
        }
        const clauseInstructions = clauseModifiers.join(', ');

        // 2. Extract quantity (defaults to 1 for numberless items)
        let qty = 1;
        const qtyMatch = qtyTokenRe.exec(working);
        if (qtyMatch) {
            const rawQty = qtyMatch[1].toLowerCase();
            qty = NUM_WORDS[rawQty] !== undefined ? NUM_WORDS[rawQty] : (parseInt(rawQty, 10) || 1);
            working = working.replace(qtyMatch[0], ' ').replace(/\s+/g, ' ').trim();
        }

        // 3. Try Hinglish / Regional mappings on this clause
        let matchedInClause = false;
        let remainingAfterHinglish = working;

        for (const [kw, itemName] of SORTED_HINGLISH_ENTRIES) {
            const kwRe = isAscii(kw)
                ? new RegExp(`\\b${escapeRegex(kw)}s?\\b`, 'i')
                : new RegExp(escapeRegex(kw), 'i');

            if (kwRe.test(remainingAfterHinglish)) {
                const menuItem = menuItems.find(i => i.name.toLowerCase() === itemName.toLowerCase());
                if (menuItem) {
                    addOrMergeItem(menuItem, qty, clauseInstructions);
                    matchedInClause = true;
                    remainingAfterHinglish = remainingAfterHinglish.replace(kwRe, ' ').replace(/\s+/g, ' ').trim();
                }
            }
        }

        // 4. Run Fuse.js on unmatched clause (fixes the old `if (items.length === 0)` bug)
        const cleanQuery = remainingAfterHinglish.replace(fillerRe, ' ').replace(/\s+/g, ' ').trim();
        if (!matchedInClause && cleanQuery.length >= 2) {
            const results = fuse.search(cleanQuery);
            if (results.length > 0 && results[0].score < 0.45) {
                addOrMergeItem(results[0].item, qty, clauseInstructions);
                matchedInClause = true;
            }
        }

        // 5. If this clause only had modifiers (e.g. "paneer pizza, extra spicy"), attach to last item
        if (!matchedInClause && clauseInstructions && items.length > 0) {
            const last = items[items.length - 1];
            if (!last.instructions.includes(clauseInstructions)) {
                last.instructions = last.instructions
                    ? `${last.instructions}, ${clauseInstructions}`
                    : clauseInstructions;
            }
        }
    }

    // Confirm intent (only when confirming without adding new items)
    if (confirmRe.test(text) && items.length === 0 && !isRemove && !isUpdateQty) {
        return { intent: 'confirm', isAmbiguous: false, items: [], ambiguous: [] };
    }

    let intent = 'unknown';
    if (isRemove) intent = 'remove';
    else if (isUpdateQty) intent = 'update_qty';
    else if (items.length > 0) intent = 'add';

    return { intent, isAmbiguous: false, items, ambiguous: [] };
}

// ── Hybrid Gemini API Parser ────────────────────────────────────────────────
async function parseWithGemini(transcript, menuItems, cart = []) {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;

    const compactMenu = menuItems.map(m => ({
        item_id: m.id,
        item: m.name,
        category: m.category,
        price: m.price,
    }));

    const prompt = [
        'You are a multilingual restaurant voice order parser (English, Hindi, Hinglish, Gujarati, Gujlish).',
        'Given the restaurant menu and current cart, parse the user transcript into strict JSON.',
        'Rules:',
        '- intent must be one of: "add", "remove", "update_qty", "confirm", "ambiguous", "unknown".',
        '- Match items ONLY from the provided menu.',
        '- If the user says a generic term like "pizza" or "burger" without specifying which one from the menu (unless removing an item already uniquely in cart), set intent="ambiguous" and list matching options in "ambiguous".',
        '- Extract per-item quantity (default 1) and special instructions/modifiers (e.g. "extra spicy", "no ice").',
        '- Return JSON matching this exact schema:',
        '{"intent":"add","items":[{"item_id":"...","item":"...","qty":1,"price":0,"instructions":""}],"ambiguous":[{"term":"...","options":["..."]}]}',
        `Menu: ${JSON.stringify(compactMenu)}`,
        `Current Cart: ${JSON.stringify(cart || [])}`,
        `Transcript: ${JSON.stringify(transcript)}`,
    ].join('\n');

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);

    try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
                contents: [{ parts: [{ text: prompt }] }],
                generationConfig: {
                    responseMimeType: 'application/json',
                    temperature: 0.1,
                },
            }),
        });

        if (!response.ok) {
            throw new Error(`Gemini HTTP ${response.status}`);
        }

        const data = await response.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (!rawText) throw new Error('Empty Gemini response');

        const parsed = JSON.parse(rawText);
        const intent = VALID_INTENTS.has(parsed.intent) ? parsed.intent : 'unknown';

        // Hydrate items against authoritative MongoDB menu
        const hydratedItems = [];
        for (const rawItem of (parsed.items || [])) {
            const match = menuItems.find(m =>
                (rawItem.item_id && m.id === rawItem.item_id) ||
                (rawItem.item && m.name.toLowerCase() === String(rawItem.item).toLowerCase())
            );
            if (match) {
                hydratedItems.push({
                    item_id: match.id,
                    item: match.name,
                    qty: Math.max(1, parseInt(rawItem.qty, 10) || 1),
                    price: match.price,
                    instructions: String(rawItem.instructions || '').trim(),
                });
            }
        }

        const ambiguousList = Array.isArray(parsed.ambiguous) ? parsed.ambiguous : [];
        const isAmbiguous = intent === 'ambiguous' && ambiguousList.length > 0;

        return {
            intent,
            isAmbiguous,
            items: hydratedItems,
            ambiguous: ambiguousList,
            ambiguousList,
            parser: 'gemini',
        };
    } catch (err) {
        console.warn('Gemini voice parse failed, falling back to local NLP:', err.message);
        return null;
    } finally {
        clearTimeout(timeout);
    }
}

async function parseTranscript(transcript, restaurantName = 'Standard Restaurant', cart = [], menuOverride = null) {
    const menuItems = Array.isArray(menuOverride) ? menuOverride : await getMenuItems(restaurantName);

    if (process.env.GEMINI_API_KEY) {
        const geminiResult = await parseWithGemini(transcript, menuItems, cart);
        if (geminiResult) return geminiResult;
    }

    const localResult = parseWithLocalNLP(transcript, menuItems, cart);
    return { ...localResult, parser: 'local' };
}

function getUpsells(cartItems) {
    const combos = getComboRules();
    const safeCart = (Array.isArray(cartItems) ? cartItems : []).filter(i => i && typeof i === 'object');
    const cartNames = safeCart.map(i => (typeof i.item === 'string' ? i.item : '').toLowerCase());
    const suggestions = [];

    for (const rule of combos) {
        const ants = (rule.antecedents || []).map(a => a.toLowerCase());
        if (ants.some(a => cartNames.includes(a))) {
            const missing = (rule.consequents || []).filter(c => !cartNames.includes(c.toLowerCase()));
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
        const hasDrink = safeCart.some(i => {
            const name = (typeof i.item === 'string' ? i.item : '').toLowerCase();
            return name.includes('coke') || name.includes('pepsi') || name.includes('lassi');
        });
        if (!hasDrink) {
            suggestions.push({
                message: 'Would you like to add a Coke or Mango Lassi to complete your meal?',
                items: ['Coke', 'Mango Lassi'],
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
router.post('/parse', optionalAuth, async (req, res) => {
    const { transcript, language, cart } = req.body;
    if (typeof transcript !== 'string' || !transcript.trim()) {
        return res.status(400).json({ error: 'transcript string is required' });
    }

    const restaurantName = resolveRestaurantName(req);
    const result = await parseTranscript(transcript, restaurantName, cart);

    if (result.isAmbiguous) {
        const list = result.ambiguousList || result.ambiguous || [];
        return res.json({
            transcript,
            language: language || 'en',
            intent: 'ambiguous',
            status: 'ambiguous',
            message: `Please specify which ${list[0]?.term || 'item'} you'd like.`,
            ambiguous_items: list,
            ambiguous: list,
            recognized_items: result.items || [],
            parser: result.parser,
        });
    }

    const items = result.items || [];
    const totalAmount = items.reduce((sum, i) => sum + i.price * i.qty, 0);

    let status = items.length > 0 ? 'success' : 'no_items_found';
    let message = items.length > 0
        ? `Recognised ${items.length} item(s) in your order.`
        : 'Could not recognise any menu items. Please try again.';

    if (result.intent === 'confirm') {
        status = 'confirm';
        message = 'Confirming your order.';
    } else if (result.intent === 'remove' && items.length > 0) {
        message = `Removing ${items.map(i => i.item).join(', ')} from your order.`;
    } else if (result.intent === 'update_qty' && items.length > 0) {
        message = `Updating quantity for ${items.map(i => `${i.item} (${i.qty})`).join(', ')}.`;
    }

    res.json({
        transcript,
        language: language || 'en',
        intent: result.intent,
        recognized_items: items,
        total_amount: totalAmount,
        status,
        message,
        parser: result.parser,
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

// POST /api/voice/confirm — create real MongoDB Order + KOT (backwards-compatible)
router.post('/confirm', optionalAuth, async (req, res) => {
    const { cart_items, table_number, customer_name } = req.body;
    if (!cart_items || !Array.isArray(cart_items) || cart_items.length === 0) {
        return res.status(400).json({ error: 'non-empty cart_items array required' });
    }

    const restaurantName = resolveRestaurantName(req);

    try {
        // Use shared helper from routes/orders.js if available
        const ordersRoute = require('./orders');
        if (typeof ordersRoute.createOrderAndKot === 'function') {
            const result = await ordersRoute.createOrderAndKot({
                items: cart_items,
                table_number,
                customer_name,
                restaurantName,
                source: 'VOICE_ORDER',
            });
            return res.json({ success: true, order: result.order, kot: result.kot });
        }

        // Fallback: persist directly via Order model
        const shortId = uuidv4().split('-')[0].toUpperCase();
        const orderId = `ORD-${shortId}`;
        const kotId = `KOT-${orderId}`;
        const normalizedItems = cart_items.map(i => ({
            item_id: i.item_id || i.id || '',
            item: i.item,
            qty: i.qty || i.quantity || 1,
            price: Number(i.price) || 0,
            instructions: i.instructions || i.special_instructions || '',
        }));
        const subtotal = normalizedItems.reduce((s, i) => s + i.price * i.qty, 0);
        const tax = Math.round(subtotal * 0.05);
        const total = subtotal + tax;

        const order = await Order.create({
            order_id: orderId,
            kot_id: kotId,
            restaurantName,
            table_number: table_number || 'Takeaway',
            customer_name: customer_name || 'Guest',
            source: 'VOICE_ORDER',
            items: normalizedItems,
            subtotal,
            tax,
            total,
            status: 'CONFIRMED',
        });

        const kot = {
            kot_id: kotId,
            order_id: orderId,
            restaurantName,
            timestamp: order.createdAt || new Date().toISOString(),
            table_number: order.table_number,
            customer_name: order.customer_name,
            items: normalizedItems.map(i => ({
                item: i.item,
                qty: i.qty,
                price: i.price,
                subtotal: i.price * i.qty,
                special_instructions: i.instructions,
            })),
            subtotal,
            tax,
            total,
            status: 'CONFIRMED',
            source: 'VOICE_ORDER',
        };

        res.json({ success: true, order, kot });
    } catch (err) {
        console.error('Error confirming voice order:', err.message);
        res.status(err.statusCode || 500).json({ error: err.statusCode ? err.message : 'Failed to confirm order' });
    }
});

// GET /api/voice/menu — return full dynamic menu for selected restaurant
router.get('/menu', optionalAuth, async (req, res) => {
    const restaurantName = resolveRestaurantName(req);
    const items = await getMenuItems(restaurantName);
    res.json(items);
});

// Export helper functions on router for unit testing
router.parseTranscript = parseTranscript;
router.parseWithLocalNLP = parseWithLocalNLP;
router.parseWithGemini = parseWithGemini;

module.exports = router;
