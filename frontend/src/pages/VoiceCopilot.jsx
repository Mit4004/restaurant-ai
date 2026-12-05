import React, { useState, useRef, useEffect, useCallback, useContext } from 'react';
import {
    Mic, MicOff, Send, ShoppingCart, Trash2, CheckCircle,
    Sparkles, Globe, Plus, Minus, AlertCircle, Volume2, VolumeX, Store
} from 'lucide-react';
import { voice as voiceApi, orders as ordersApi } from '../api';
import { AuthContext } from '../context/AuthContext';

const DEMO_PHRASES = [
    "I want two paneer pizzas and one coke",
    "Do paneer tikka aur ek mango lassi",
    "Ek chicken burger, do classic fries aur ek pepsi",
    "Ek gulab jamun aur ek cold coffee",
];

const LANGUAGES = [
    { code: 'en',       label: 'English',  speech: 'en-IN' },
    { code: 'hi',       label: 'हिंदी',     speech: 'hi-IN' },
    { code: 'gu',       label: 'ગુજરાતી',   speech: 'gu-IN' },
    { code: 'hinglish', label: 'Hinglish', speech: 'en-IN' },
];

const ORDER_STEPS = [
    { key: 'CONFIRMED', label: 'Confirmed' },
    { key: 'PREPARING', label: 'Preparing' },
    { key: 'READY', label: 'Ready' },
    { key: 'SERVED', label: 'Served' },
];

// Merge a freshly-parsed item into the cart instead of creating a duplicate row
function mergeIntoCart(cart, incoming) {
    const next = [...cart];
    for (const item of incoming) {
        const existing = next.findIndex(c => c.item.toLowerCase() === item.item.toLowerCase());
        if (existing >= 0) {
            next[existing] = {
                ...next[existing],
                qty: next[existing].qty + item.qty,
                instructions: item.instructions || next[existing].instructions,
            };
        } else {
            next.push(item);
        }
    }
    return next;
}

export default function VoiceCopilot() {
    const { user, selectedRestaurant } = useContext(AuthContext);
    const [transcript, setTranscript] = useState('');
    const [isListening, setIsListening] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [cart, setCart] = useState([]);
    const [upsells, setUpsells] = useState([]);
    const [confirmedKOT, setConfirmedKOT] = useState(null);
    const [confirmedOrder, setConfirmedOrder] = useState(null);
    const [orderStatus, setOrderStatus] = useState('CONFIRMED');
    const [tableNumber, setTableNumber] = useState('');
    const [customerName, setCustomerName] = useState(() => user?.name || '');
    const [lang, setLang] = useState('en');
    const [ttsEnabled, setTtsEnabled] = useState(false);
    const [message, setMessage] = useState(null); // { text, tone: 'ok' | 'error' }
    const [ambiguousOptions, setAmbiguousOptions] = useState(null);
    const [menuItems, setMenuItems] = useState([]);
    const [speechSupported, setSpeechSupported] = useState(true);
    const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

    const recognitionRef = useRef(null);

    const speak = useCallback((text) => {
        if (!ttsEnabled || !text || !ttsSupported) return;
        try {
            window.speechSynthesis.cancel();
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.lang = LANGUAGES.find(l => l.code === lang)?.speech || 'en-IN';
            window.speechSynthesis.speak(utterance);
        } catch {
            // ignore TTS errors
        }
    }, [ttsEnabled, ttsSupported, lang]);

    // The live menu is needed to price upsell suggestions correctly
    useEffect(() => {
        voiceApi.getMenu(selectedRestaurant)
            .then(data => setMenuItems(Array.isArray(data) ? data : []))
            .catch(() => setMenuItems([]));
    }, [selectedRestaurant]);

    // Poll live order status every 5s while order is active
    useEffect(() => {
        const orderId = confirmedOrder?.order_id || confirmedOrder?._id || confirmedKOT?.order_id;
        if (!orderId) return;
        if (orderStatus === 'SERVED' || orderStatus === 'CANCELLED') return;

        const timer = setInterval(async () => {
            try {
                const updated = await ordersApi.getOne(orderId);
                const nextStatus = updated?.status || updated?.order?.status;
                if (nextStatus) setOrderStatus(nextStatus);
            } catch {
                // ignore transient polling errors
            }
        }, 5000);

        return () => clearInterval(timer);
    }, [confirmedOrder, confirmedKOT, orderStatus]);

    // ── Web Speech API ──────────────────────────────────────────────
    useEffect(() => {
        const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
        if (!SpeechRecognition) {
            setSpeechSupported(false);
            return;
        }

        const recognition = new SpeechRecognition();
        recognition.continuous = false;
        recognition.interimResults = true;
        recognition.lang = LANGUAGES.find(l => l.code === lang)?.speech || 'en-IN';

        recognition.onresult = (e) => {
            setTranscript(Array.from(e.results).map(r => r[0].transcript).join(''));
        };
        recognition.onerror = () => setIsListening(false);
        recognition.onend = () => setIsListening(false);

        recognitionRef.current = recognition;
        return () => recognition.abort();
    }, [lang]);

    const toggleMic = () => {
        if (isListening) {
            recognitionRef.current?.stop();
            setIsListening(false);
            return;
        }
        setTranscript('');
        setMessage(null);
        setAmbiguousOptions(null);
        try {
            recognitionRef.current?.start();
            setIsListening(true);
        } catch {
            setIsListening(false);
        }
    };

    // ── Order parsing ───────────────────────────────────────────────
    const refreshUpsells = useCallback(async (currentCart) => {
        if (!currentCart.length) {
            setUpsells([]);
            return;
        }
        try {
            const data = await voiceApi.upsell(currentCart);
            const suggestions = data.upsell_suggestions || [];
            setUpsells(suggestions);
            if (suggestions.length && suggestions[0].message) {
                speak(suggestions[0].message);
            }
        } catch {
            setUpsells([]);
        }
    }, [speak]);

    const confirmOrder = useCallback(async () => {
        if (!cart.length) return;
        setIsProcessing(true);
        setMessage(null);
        try {
            const result = await ordersApi.create({
                items: cart.map(i => ({
                    item_id: i.item_id,
                    item: i.item,
                    qty: i.qty,
                    price: i.price,
                    instructions: i.instructions || '',
                })),
                table_number: tableNumber.trim() || undefined,
                customer_name: customerName.trim() || undefined,
                restaurantName: selectedRestaurant,
                source: 'VOICE_ORDER',
            });
            if (result?.success || result?.order || result?.kot) {
                const kotData = result.kot || result.order;
                setConfirmedKOT(kotData);
                setConfirmedOrder(result.order || null);
                setOrderStatus(result.order?.status || 'CONFIRMED');
                setUpsells([]);
                setMessage(null);
                speak(`Order confirmed! Kitchen ticket ${kotData?.kot_id || ''} sent to the kitchen.`);
            }
        } catch (err) {
            setMessage({
                text: err?.response?.data?.error || 'Failed to send the order to the kitchen.',
                tone: 'error',
            });
        } finally {
            setIsProcessing(false);
        }
    }, [cart, tableNumber, customerName, selectedRestaurant, speak]);

    const parseOrder = useCallback(async (textOverride) => {
        const text = (textOverride ?? transcript).trim();
        if (!text) return;

        setIsProcessing(true);
        setMessage(null);
        setAmbiguousOptions(null);

        try {
            const result = await voiceApi.parse(text, lang, selectedRestaurant, cart);
            const intent = result.intent || (result.status === 'ambiguous' ? 'ambiguous' : 'add');
            const parsedItems = result.recognized_items?.length
                ? result.recognized_items
                : (result.items || []);

            if (intent === 'ambiguous' || result.status === 'ambiguous') {
                const firstAmbiguous = result.ambiguous_items?.[0] || result.ambiguous?.[0] || result.ambiguous;
                if (firstAmbiguous) setAmbiguousOptions(firstAmbiguous);
                const msg = result.message || 'Which dish did you mean?';
                setMessage({ text: msg, tone: 'ok' });
                speak(msg);
                return;
            }

            if (intent === 'confirm') {
                if (!cart.length) {
                    const msg = 'Your cart is empty — add items before confirming.';
                    setMessage({ text: msg, tone: 'error' });
                    speak(msg);
                } else if (!confirmedKOT) {
                    await confirmOrder();
                }
                return;
            }

            if (intent === 'remove') {
                if (!parsedItems.length) {
                    const msg = result.message || 'Which item would you like to remove?';
                    setMessage({ text: msg, tone: 'error' });
                    speak(msg);
                    return;
                }
                const namesToRemove = new Set(parsedItems.map(i => (i.item || '').toLowerCase()));
                const idsToRemove = new Set(parsedItems.map(i => i.item_id).filter(Boolean));
                const nextCart = cart.filter(c =>
                    !namesToRemove.has((c.item || '').toLowerCase()) &&
                    !(c.item_id && idsToRemove.has(c.item_id))
                );
                setCart(nextCart);
                const msg = result.message || `Removed ${parsedItems.map(i => i.item).join(', ')}.`;
                setMessage({ text: msg, tone: 'ok' });
                speak(msg);
                await refreshUpsells(nextCart);
                return;
            }

            if (intent === 'update_qty') {
                if (!parsedItems.length) {
                    const msg = result.message || 'Could not find which item quantity to update.';
                    setMessage({ text: msg, tone: 'error' });
                    speak(msg);
                    return;
                }
                let nextCart = [...cart];
                for (const incoming of parsedItems) {
                    const idx = nextCart.findIndex(c =>
                        (incoming.item_id && c.item_id === incoming.item_id) ||
                        c.item.toLowerCase() === (incoming.item || '').toLowerCase()
                    );
                    if (idx >= 0) {
                        if (incoming.qty < 1) {
                            nextCart.splice(idx, 1);
                        } else {
                            nextCart[idx] = { ...nextCart[idx], qty: incoming.qty };
                        }
                    } else if (incoming.qty > 0) {
                        nextCart.push(incoming);
                    }
                }
                setCart(nextCart);
                const msg = result.message || 'Updated item quantities.';
                setMessage({ text: msg, tone: 'ok' });
                speak(msg);
                await refreshUpsells(nextCart);
                return;
            }

            if (parsedItems.length) {
                const newCart = mergeIntoCart(cart, parsedItems);
                setCart(newCart);
                const msg = result.message || `Added ${parsedItems.map(i => `${i.qty}× ${i.item}`).join(', ')}.`;
                setMessage({ text: msg, tone: 'ok' });
                speak(msg);
                await refreshUpsells(newCart);
            } else {
                const msg = result.message || 'Could not recognise any menu items — try naming a dish.';
                setMessage({ text: msg, tone: 'error' });
                speak(msg);
            }
        } catch {
            setMessage({ text: 'Could not reach the ordering service. Is the backend running?', tone: 'error' });
        } finally {
            setIsProcessing(false);
        }
    }, [transcript, lang, selectedRestaurant, cart, confirmedKOT, confirmOrder, refreshUpsells, speak]);

    // Re-parse with the clarified dish name folded into the sentence
    const resolveAmbiguity = (selectedOption) => {
        const clarified = `${transcript} (${selectedOption})`;
        setTranscript(clarified);
        setAmbiguousOptions(null);
        parseOrder(clarified);
    };

    const removeFromCart = (idx) => {
        const next = cart.filter((_, i) => i !== idx);
        setCart(next);
        if (next.length) refreshUpsells(next); else setUpsells([]);
    };

    const updateQty = (idx, qty) => {
        if (qty < 1) return removeFromCart(idx);
        setCart(prev => prev.map((item, i) => i === idx ? { ...item, qty } : item));
    };

    const addUpsell = async (itemName) => {
        // Price from the live menu — never guess
        const menuItem = menuItems.find(m => (m.name || '').toLowerCase() === (itemName || '').toLowerCase());
        if (!menuItem) {
            setMessage({ text: `${itemName} isn't on the menu right now.`, tone: 'error' });
            return;
        }
        const newCart = mergeIntoCart(cart, [{
            item_id: menuItem.id || menuItem._id,
            item: menuItem.name,
            qty: 1,
            price: menuItem.price,
        }]);
        setCart(newCart);
        await refreshUpsells(newCart);
    };

    const resetAll = () => {
        setTranscript('');
        setCart([]);
        setUpsells([]);
        setConfirmedKOT(null);
        setConfirmedOrder(null);
        setOrderStatus('CONFIRMED');
        setAmbiguousOptions(null);
        setMessage(null);
    };

    const cartTotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
    const cartTax = Math.round(cartTotal * 0.05);

    return (
        <div className="px-6 md:px-8 pt-6 pb-16 max-w-[1400px] mx-auto space-y-6">
            {/* Header */}
            <div className="card-warm p-6 flex items-start justify-between flex-wrap gap-4">
                <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                        <h2 className="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2.5">
                            <Mic className="text-clay" size={24} /> Voice ordering
                        </h2>
                        <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-surface border border-line text-ink-soft">
                            <Store size={12} className="text-clay" /> {selectedRestaurant}
                        </span>
                    </div>
                    <p className="text-sm text-ink-soft mt-1">
                        Say your order naturally — we'll pick out the dishes and quantities.
                    </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                    <Globe size={14} className="text-ink-mute mr-1" />
                    {LANGUAGES.map(l => (
                        <button key={l.code} onClick={() => setLang(l.code)}
                            className={`text-xs px-3 py-1.5 rounded-lg font-bold transition-all ${
                                lang === l.code
                                    ? 'bg-clay text-white shadow-sm'
                                    : 'bg-surface text-ink-soft border border-line hover:border-clay/30'
                            }`}>
                            {l.label}
                        </button>
                    ))}
                    {ttsSupported && (
                        <button
                            type="button"
                            onClick={() => {
                                const next = !ttsEnabled;
                                setTtsEnabled(next);
                                if (!next) window.speechSynthesis.cancel();
                            }}
                            aria-label={ttsEnabled ? 'Disable voice replies' : 'Enable voice replies'}
                            className={`ml-1 text-xs px-3 py-1.5 rounded-lg font-bold transition-all inline-flex items-center gap-1.5 ${
                                ttsEnabled
                                    ? 'bg-basil text-white shadow-sm'
                                    : 'bg-surface text-ink-soft border border-line hover:border-clay/30'
                            }`}
                        >
                            {ttsEnabled ? <Volume2 size={13} /> : <VolumeX size={13} />}
                            {ttsEnabled ? 'Voice on' : 'Voice off'}
                        </button>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* ── Left: mic + transcript ── */}
                <div className="space-y-5">
                    <div className="card p-8 flex flex-col items-center gap-6">
                        {/* Mic */}
                        <div className="relative">
                            {isListening && (
                                <>
                                    <span className="absolute inset-0 rounded-full animate-ping"
                                        style={{ background: 'rgba(192,71,47,0.25)' }} />
                                    <span className="absolute -inset-4 rounded-full animate-ping"
                                        style={{ background: 'rgba(192,71,47,0.12)', animationDelay: '0.3s' }} />
                                </>
                            )}
                            <button onClick={toggleMic} disabled={!speechSupported}
                                aria-label={isListening ? 'Stop listening' : 'Start listening'}
                                className="relative w-24 h-24 rounded-full flex items-center justify-center transition-all active:scale-95 disabled:opacity-40"
                                style={{
                                    background: isListening
                                        ? 'linear-gradient(135deg,#9E3524,#C0472F)'
                                        : 'linear-gradient(135deg,#C0472F,#E08A3C)',
                                    boxShadow: isListening
                                        ? '0 0 36px rgba(192,71,47,0.45)'
                                        : '0 10px 28px rgba(192,71,47,0.28)',
                                }}>
                                {isListening ? <MicOff size={34} className="text-white" /> : <Mic size={34} className="text-white" />}
                            </button>
                        </div>

                        <div className="text-center">
                            <p className="font-bold text-ink">
                                {!speechSupported ? 'Voice input unavailable'
                                    : isListening ? 'Listening…' : 'Tap to speak your order'}
                            </p>
                            <p className="text-xs text-ink-mute mt-1">
                                {!speechSupported
                                    ? 'Your browser has no speech recognition — type your order below.'
                                    : isListening ? 'Name the dish and how many you want'
                                    : 'Or type it below instead'}
                            </p>
                        </div>

                        {/* Transcript */}
                        <div className="w-full space-y-3">
                            <textarea value={transcript} onChange={e => setTranscript(e.target.value)} rows={3}
                                placeholder='e.g. "I want two paneer pizzas and one coke"'
                                className="field resize-none" />

                            <div className="flex gap-2">
                                <button onClick={() => parseOrder()} disabled={isProcessing || !transcript.trim()}
                                    className="btn btn-primary flex-1">
                                    <Send size={15} />
                                    {isProcessing ? 'Reading…' : 'Add to order'}
                                </button>
                                <button onClick={resetAll} aria-label="Clear everything" className="btn btn-ghost px-4">
                                    <Trash2 size={15} />
                                </button>
                            </div>
                        </div>

                        {/* Ambiguity prompt */}
                        {ambiguousOptions && (
                            <div className="w-full p-4 rounded-xl bg-saffron-soft border border-saffron/30">
                                <p className="text-sm font-bold text-saffron-dark mb-2.5">
                                    Which {ambiguousOptions.term} did you mean?
                                </p>
                                <div className="flex flex-wrap gap-2">
                                    {ambiguousOptions.options.map((opt, i) => (
                                        <button key={i} onClick={() => resolveAmbiguity(opt)}
                                            className="text-xs px-3 py-1.5 rounded-lg font-bold bg-surface border border-saffron/40 text-saffron-dark hover:bg-saffron hover:text-white transition-all">
                                            {opt}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        {message && (
                            <div className={`w-full text-xs font-medium px-4 py-2.5 rounded-xl border flex items-center gap-2 ${
                                message.tone === 'error'
                                    ? 'text-chili bg-chili-soft border-chili/25'
                                    : 'text-basil bg-basil-soft border-basil/25'
                            }`}>
                                {message.tone === 'error' ? <AlertCircle size={14} /> : <CheckCircle size={14} />}
                                {message.text}
                            </div>
                        )}
                    </div>

                    {/* Try-it phrases */}
                    <div className="card p-5">
                        <p className="eyebrow mb-3">Try saying</p>
                        <div className="flex flex-wrap gap-2">
                            {DEMO_PHRASES.map((p, i) => (
                                <button key={i} onClick={() => { setTranscript(p); setMessage(null); }}
                                    className="text-xs px-3 py-1.5 rounded-lg bg-sand text-ink-soft border border-line hover:border-clay/40 hover:text-ink transition-all text-left">
                                    “{p}”
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* ── Right: cart, upsell, KOT ── */}
                <div className="space-y-5">
                    {/* Cart */}
                    <div className="card overflow-hidden">
                        <div className="px-5 py-4 border-b border-line bg-sand flex items-center justify-between">
                            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                                <ShoppingCart size={15} className="text-clay" /> Your order
                            </h3>
                            <span className="text-xs font-semibold text-ink-mute">
                                {cart.length} item{cart.length !== 1 ? 's' : ''}
                            </span>
                        </div>

                        {cart.length === 0 ? (
                            <div className="p-12 text-center">
                                <ShoppingCart size={32} className="mx-auto mb-3 text-ink-mute opacity-40" />
                                <p className="text-sm text-ink-soft">Speak or type to start your order.</p>
                            </div>
                        ) : (
                            <div className="p-4 space-y-3">
                                {cart.map((item, i) => (
                                    <div key={i} className="flex items-center gap-3 p-3 rounded-xl bg-canvas border border-line">
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-ink truncate">{item.item}</p>
                                            <p className="text-xs text-ink-mute">₹{item.price} each</p>
                                            {item.instructions && (
                                                <p className="text-xs text-saffron-dark mt-0.5">Note: {item.instructions}</p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1 bg-surface border border-line rounded-lg p-0.5">
                                            <button onClick={() => updateQty(i, item.qty - 1)} aria-label="Decrease"
                                                className="w-7 h-7 rounded-md text-ink-soft hover:bg-sand flex items-center justify-center transition-colors">
                                                <Minus size={13} />
                                            </button>
                                            <span className="text-sm font-bold text-ink w-5 text-center">{item.qty}</span>
                                            <button onClick={() => updateQty(i, item.qty + 1)} aria-label="Increase"
                                                className="w-7 h-7 rounded-md text-ink-soft hover:bg-sand flex items-center justify-center transition-colors">
                                                <Plus size={13} />
                                            </button>
                                        </div>
                                        <p className="text-sm font-extrabold text-ink w-16 text-right">
                                            ₹{item.price * item.qty}
                                        </p>
                                        <button onClick={() => removeFromCart(i)} aria-label={`Remove ${item.item}`}
                                            className="text-ink-mute hover:text-chili transition-colors">
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}

                                {/* Totals */}
                                <div className="border-t border-line pt-3 space-y-1.5">
                                    <div className="flex justify-between text-xs text-ink-mute">
                                        <span>Subtotal</span><span>₹{cartTotal}</span>
                                    </div>
                                    <div className="flex justify-between text-xs text-ink-mute">
                                        <span>GST (5%)</span><span>₹{cartTax}</span>
                                    </div>
                                    <div className="flex justify-between text-base font-extrabold text-ink pt-1">
                                        <span>Total</span><span className="text-clay">₹{cartTotal + cartTax}</span>
                                    </div>
                                </div>

                                {/* Optional customer & table info */}
                                {!confirmedKOT && (
                                    <div className="grid grid-cols-2 gap-2.5 pt-2">
                                        <input
                                            type="text"
                                            value={tableNumber}
                                            onChange={e => setTableNumber(e.target.value)}
                                            placeholder="Table # (optional)"
                                            aria-label="Table number"
                                            className="field text-xs py-2"
                                        />
                                        <input
                                            type="text"
                                            value={customerName}
                                            onChange={e => setCustomerName(e.target.value)}
                                            placeholder="Your name (optional)"
                                            aria-label="Customer name"
                                            className="field text-xs py-2"
                                        />
                                    </div>
                                )}

                                <button onClick={confirmOrder}
                                    disabled={isProcessing || Boolean(confirmedKOT) || cartTotal <= 0}
                                    className="btn btn-success w-full py-3">
                                    <CheckCircle size={16} />
                                    {isProcessing ? 'Sending…' : 'Confirm & send to kitchen'}
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Upsell */}
                    {upsells.length > 0 && !confirmedKOT && (
                        <div className="card p-5 border-saffron/40 bg-saffron-soft">
                            <div className="flex items-center gap-2 mb-3">
                                <Sparkles size={15} className="text-saffron-dark" />
                                <h3 className="text-sm font-bold text-saffron-dark">Goes well with this</h3>
                            </div>
                            {upsells.map((u, i) => (
                                <div key={i} className="mb-3 last:mb-0">
                                    <p className="text-sm text-ink-soft mb-2">{u.message}</p>
                                    {u.savings > 0 && (
                                        <p className="text-xs font-bold text-basil mb-2">Save ₹{u.savings} as a combo</p>
                                    )}
                                    <div className="flex flex-wrap gap-2">
                                        {u.items.map((item, j) => (
                                            <button key={j} onClick={() => addUpsell(item)}
                                                className="text-xs px-3 py-1.5 rounded-lg font-bold bg-surface border border-saffron/40 text-saffron-dark hover:bg-saffron hover:text-white transition-all inline-flex items-center gap-1">
                                                <Plus size={11} /> {item}
                                            </button>
                                        ))}
                                        <button onClick={() => setUpsells([])}
                                            className="text-xs px-3 py-1.5 rounded-lg font-semibold text-ink-mute hover:text-ink-soft transition-colors">
                                            No thanks
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* KOT */}
                    {confirmedKOT && (
                        <div className="card overflow-hidden border-basil/40">
                            <div className="px-5 py-4 border-b border-basil/20 bg-basil-soft flex items-center gap-2">
                                <CheckCircle size={17} className="text-basil" />
                                <h3 className="text-sm font-bold text-basil">Order sent to the kitchen</h3>
                                <span className="ml-auto text-xs font-mono text-ink-mute">{confirmedKOT.kot_id}</span>
                            </div>
                            <div className="p-5 space-y-4">
                                {/* Live order-status stepper */}
                                {orderStatus === 'CANCELLED' ? (
                                    <div className="px-3 py-2 rounded-xl bg-chili-soft border border-chili/25 text-chili text-xs font-bold text-center">
                                        Order Cancelled
                                    </div>
                                ) : (
                                    <div className="py-2">
                                        <div className="flex items-center justify-between gap-1">
                                            {ORDER_STEPS.map((step, idx) => {
                                                const activeIdx = Math.max(0, ORDER_STEPS.findIndex(s => s.key === orderStatus));
                                                const done = idx <= activeIdx;
                                                const current = idx === activeIdx;
                                                return (
                                                    <React.Fragment key={step.key}>
                                                        <div className="flex flex-col items-center gap-1 flex-1 min-w-0">
                                                            <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-extrabold transition-all ${
                                                                done
                                                                    ? 'bg-basil text-white'
                                                                    : 'bg-sand text-ink-mute border border-line'
                                                            } ${current ? 'ring-4 ring-basil/20' : ''}`}>
                                                                {idx + 1}
                                                            </div>
                                                            <span className={`text-[11px] font-bold truncate ${
                                                                done ? 'text-basil' : 'text-ink-mute'
                                                            }`}>
                                                                {step.label}
                                                            </span>
                                                        </div>
                                                        {idx < ORDER_STEPS.length - 1 && (
                                                            <div className={`h-0.5 flex-1 -mt-4 rounded ${
                                                                idx < activeIdx ? 'bg-basil' : 'bg-line'
                                                            }`} />
                                                        )}
                                                    </React.Fragment>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-1.5">
                                    {(confirmedKOT.items || []).map((item, i) => (
                                        <div key={i} className="flex justify-between text-sm">
                                            <span className="text-ink font-semibold">{item.qty}× {item.item}</span>
                                            <span className="text-ink-mute">₹{item.subtotal ?? item.price * item.qty}</span>
                                        </div>
                                    ))}
                                </div>
                                <div className="flex justify-between text-base font-extrabold text-ink pt-3 border-t border-line">
                                    <span>Total paid</span>
                                    <span className="text-basil">₹{confirmedKOT.total}</span>
                                </div>
                                <button onClick={resetAll} className="btn btn-ghost w-full">
                                    Start a new order
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
