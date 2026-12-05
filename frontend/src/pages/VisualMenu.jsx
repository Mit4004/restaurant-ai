import React, { useState, useEffect, useCallback, useContext } from 'react';
import {
    ShoppingCart, Trash2, CheckCircle, Sparkles, X, Pizza, Sandwich,
    Utensils, Coffee, IceCream, ChefHat, Plus, Minus, ArrowRight, Soup, Store
} from 'lucide-react';
import { voice as voiceApi, orders as ordersApi } from '../api';
import { AuthContext } from '../context/AuthContext';

const ORDER_STEPS = [
    { key: 'CONFIRMED', label: 'Confirmed' },
    { key: 'PREPARING', label: 'Preparing' },
    { key: 'READY', label: 'Ready' },
    { key: 'SERVED', label: 'Served' },
];

const CATEGORY_ICONS = {
    Pizza: Pizza,
    Burger: Sandwich,
    Sides: Utensils,
    Beverage: Coffee,
    Dessert: IceCream,
    Starter: ChefHat,
    Indian: Soup,
    Pasta: Utensils,
};

// Warm, food-forward tile treatments — one per category
const CATEGORY_TILE = {
    Pizza:    { bg: 'linear-gradient(135deg,#FBEAE5,#F7D9CF)', fg: '#C0472F' },
    Burger:   { bg: 'linear-gradient(135deg,#FDF1E2,#F8E2C4)', fg: '#C06F26' },
    Sides:    { bg: 'linear-gradient(135deg,#FAF3E0,#F2E7C9)', fg: '#A38222' },
    Beverage: { bg: 'linear-gradient(135deg,#E9EDF7,#D8E1F2)', fg: '#3B5BA5' },
    Dessert:  { bg: 'linear-gradient(135deg,#F3ECF4,#E7DAEA)', fg: '#7A4E7F' },
    Starter:  { bg: 'linear-gradient(135deg,#E6F2EC,#D2E8DD)', fg: '#2F7D5B' },
    Indian:   { bg: 'linear-gradient(135deg,#FBEDD8,#F5DFBC)', fg: '#A65B3E' },
    Pasta:    { bg: 'linear-gradient(135deg,#FDECE6,#F8D9CE)', fg: '#B03A2E' },
};
const DEFAULT_TILE = { bg: 'linear-gradient(135deg,#F3EBDF,#E8DDCC)', fg: '#6B5749' };

export default function VisualMenu() {
    const { user, selectedRestaurant } = useContext(AuthContext);
    const [menuItems, setMenuItems] = useState([]);
    const [menuLoading, setMenuLoading] = useState(true);
    const [cart, setCart] = useState([]);
    const [upsells, setUpsells] = useState([]);
    const [confirmedKOT, setConfirmedKOT] = useState(null);
    const [confirmedOrder, setConfirmedOrder] = useState(null);
    const [orderStatus, setOrderStatus] = useState('CONFIRMED');
    const [tableNumber, setTableNumber] = useState('');
    const [customerName, setCustomerName] = useState(() => user?.name || '');
    const [isProcessing, setIsProcessing] = useState(false);
    const [message, setMessage] = useState('');

    const [activeCategory, setActiveCategory] = useState('All');
    const [isCartOpen, setIsCartOpen] = useState(false);

    useEffect(() => {
        setMenuLoading(true);
        voiceApi.getMenu(selectedRestaurant)
            .then(data => setMenuItems(Array.isArray(data) ? data : []))
            .catch(() => setMessage('Could not load the menu. Is the backend running?'))
            .finally(() => setMenuLoading(false));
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

    const refreshUpsells = useCallback(async (currentCart) => {
        if (!currentCart.length) return setUpsells([]);
        try {
            const res = await voiceApi.upsell(currentCart);
            setUpsells(res.upsell_suggestions || []);
        } catch {
            setUpsells([]);
        }
    }, []);

    // Single place that mutates the cart, so upsells always match what's in it
    const applyCart = useCallback((nextCart) => {
        setCart(nextCart);
        refreshUpsells(nextCart);
    }, [refreshUpsells]);

    const addItem = (menuItem) => {
        const existing = cart.findIndex(i => i.item === menuItem.name);
        const next = existing >= 0
            ? cart.map((i, idx) => idx === existing ? { ...i, qty: i.qty + 1 } : i)
            : [...cart, { item_id: menuItem.id || menuItem._id, item: menuItem.name, qty: 1, price: menuItem.price }];
        applyCart(next);
    };

    const addUpsell = (itemName) => {
        const menuItem = menuItems.find(m => (m.name || '').toLowerCase() === (itemName || '').toLowerCase());
        if (!menuItem) return;
        addItem(menuItem);
    };

    const updateQty = (idx, qty) => {
        applyCart(qty < 1
            ? cart.filter((_, i) => i !== idx)
            : cart.map((item, i) => i === idx ? { ...item, qty } : item));
    };

    const confirmOrder = async () => {
        if (!cart.length) return;
        setIsProcessing(true);
        setMessage('');
        try {
            const result = await ordersApi.create({
                items: cart.map(i => ({
                    item_id: i.item_id,
                    item: i.item,
                    qty: i.qty,
                    price: i.price,
                })),
                table_number: tableNumber.trim() || undefined,
                customer_name: customerName.trim() || undefined,
                restaurantName: selectedRestaurant,
                source: 'KIOSK_ORDER',
            });
            if (result?.success || result?.order || result?.kot) {
                setConfirmedKOT(result.kot || result.order);
                setConfirmedOrder(result.order || null);
                setOrderStatus(result.order?.status || 'CONFIRMED');
                setUpsells([]);
            }
        } catch (err) {
            setMessage(err?.response?.data?.error || 'Failed to place the order. Please try again.');
        } finally {
            setIsProcessing(false);
        }
    };

    const startNewOrder = () => {
        setCart([]);
        setUpsells([]);
        setConfirmedKOT(null);
        setConfirmedOrder(null);
        setOrderStatus('CONFIRMED');
        setIsCartOpen(false);
    };

    const cartTotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
    const cartTax = Math.round(cartTotal * 0.05);
    const finalTotal = cartTotal + cartTax;
    const totalItems = cart.reduce((s, i) => s + i.qty, 0);

    const categories = ['All', ...new Set(menuItems.map(i => i.category).filter(Boolean))];
    const filteredMenu = activeCategory === 'All'
        ? menuItems
        : menuItems.filter(i => i.category === activeCategory);

    return (
        <div className="min-h-full pb-32">
            {/* Sticky header + category filter */}
            <div className="sticky top-0 z-20 px-6 md:px-8 py-5 border-b border-line"
                style={{ background: 'rgba(251,247,240,0.92)', backdropFilter: 'blur(16px)' }}>
                <div className="max-w-7xl mx-auto flex flex-col gap-4">
                    <div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                            <h2 className="text-2xl font-extrabold text-ink tracking-tight">Our menu</h2>
                            <span className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-full bg-surface border border-line text-ink-soft">
                                <Store size={12} className="text-clay" /> {selectedRestaurant}
                            </span>
                        </div>
                        <p className="text-sm text-ink-soft mt-0.5">Tap a dish to add it to your order.</p>
                    </div>

                    <div className="flex items-center gap-2 overflow-x-auto pb-1 hide-scrollbar">
                        {categories.map(cat => (
                            <button key={cat} onClick={() => setActiveCategory(cat)}
                                className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-bold transition-all ${
                                    activeCategory === cat
                                        ? 'bg-clay text-white shadow-sm'
                                        : 'bg-surface text-ink-soft border border-line hover:border-clay/30'
                                }`}>
                                {cat}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* Grid */}
            <div className="px-6 md:px-8 mt-7 max-w-7xl mx-auto">
                {menuLoading ? (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                        {[...Array(8)].map((_, i) => <div key={i} className="skeleton h-64" />)}
                    </div>
                ) : filteredMenu.length === 0 ? (
                    <div className="card p-16 text-center">
                        <Utensils size={36} className="mx-auto mb-3 text-ink-mute opacity-40" />
                        <p className="text-sm font-medium text-ink-soft">
                            {menuItems.length === 0 ? 'The menu is empty.' : 'Nothing in this category.'}
                        </p>
                        {menuItems.length === 0 && (
                            <p className="text-xs text-ink-mute mt-1">
                                Ask staff to seed the menu, or add dishes from Menu setup.
                            </p>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                        {filteredMenu.map((item, idx) => {
                            const tile = CATEGORY_TILE[item.category] || DEFAULT_TILE;
                            const Icon = CATEGORY_ICONS[item.category] || ChefHat;
                            const inCart = cart.find(c => c.item === item.name);

                            return (
                                <div key={item._id || `${item.id}-${item.name}-${idx}`}
                                    className="card kpi-hover overflow-hidden flex flex-col">
                                    {/* Illustrative tile */}
                                    <div className="h-32 flex flex-col items-center justify-center relative"
                                        style={{ background: tile.bg }}>
                                        <Icon size={30} style={{ color: tile.fg }} />
                                        <span className="absolute bottom-3 text-[10px] font-bold uppercase tracking-widest px-2.5 py-1 rounded-full bg-surface/70"
                                            style={{ color: tile.fg }}>
                                            {item.category}
                                        </span>
                                    </div>

                                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                        <h3 className="text-base font-extrabold text-ink leading-snug">{item.name}</h3>
                                        <div className="flex items-center justify-between">
                                            <p className="text-lg font-extrabold text-ink">₹{item.price}</p>
                                            <button onClick={() => addItem(item)}
                                                aria-label={`Add ${item.name}`}
                                                className="h-10 min-w-[40px] px-3 rounded-full flex items-center justify-center gap-1.5 font-bold text-sm transition-all bg-clay-soft text-clay hover:bg-clay hover:text-white">
                                                <Plus size={17} />
                                                {inCart && <span className="text-xs">{inCart.qty}</span>}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Floating cart button */}
            {cart.length > 0 && !isCartOpen && (
                <button onClick={() => setIsCartOpen(true)}
                    className="fixed bottom-8 right-8 z-40 px-6 py-4 rounded-full flex items-center gap-4 text-white transition-all hover:scale-105"
                    style={{ background: 'linear-gradient(135deg,#C0472F,#E08A3C)', boxShadow: '0 12px 32px rgba(192,71,47,0.35)' }}>
                    <div className="relative">
                        <ShoppingCart size={22} />
                        <span className="absolute -top-2 -right-2 bg-white text-clay text-[10px] w-5 h-5 rounded-full flex items-center justify-center font-extrabold">
                            {totalItems}
                        </span>
                    </div>
                    <div className="text-left leading-tight">
                        <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">View order</p>
                        <p className="text-sm font-extrabold">₹{finalTotal}</p>
                    </div>
                </button>
            )}

            {/* Cart drawer */}
            {isCartOpen && (
                <>
                    <div className="fixed inset-0 bg-ink/30 backdrop-blur-sm z-50"
                        onClick={() => setIsCartOpen(false)} />

                    <div className="fixed top-0 right-0 h-full w-full max-w-md bg-canvas border-l border-line z-50 flex flex-col"
                        style={{ boxShadow: '-8px 0 40px rgba(43,29,22,0.12)' }}>
                        {/* Drawer header */}
                        <div className="p-5 border-b border-line bg-surface flex items-center justify-between">
                            <h2 className="text-lg font-extrabold text-ink flex items-center gap-2.5">
                                <ShoppingCart className="text-clay" size={20} /> Your order
                            </h2>
                            <button onClick={() => setIsCartOpen(false)} aria-label="Close cart"
                                className="w-9 h-9 rounded-full flex items-center justify-center bg-sand text-ink-soft hover:text-ink transition-colors">
                                <X size={18} />
                            </button>
                        </div>

                        {/* Drawer body */}
                        <div className="flex-1 overflow-y-auto p-5 space-y-5">
                            {confirmedKOT ? (
                                <div className="card p-6 text-center border-basil/40 bg-basil-soft">
                                    <CheckCircle size={40} className="mx-auto mb-3 text-basil" />
                                    <h3 className="text-lg font-extrabold text-basil">Order confirmed</h3>
                                    <p className="text-xs font-mono text-ink-mute mt-1">{confirmedKOT.kot_id}</p>
                                    <p className="text-sm text-ink-soft mt-3">
                                        We've sent it to the kitchen. Collect from the counter shortly.
                                    </p>

                                    {/* Live order-status stepper */}
                                    {orderStatus === 'CANCELLED' ? (
                                        <div className="mt-4 px-3 py-2 rounded-xl bg-chili-soft border border-chili/25 text-chili text-xs font-bold">
                                            Order Cancelled
                                        </div>
                                    ) : (
                                        <div className="mt-5 py-2">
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
                                                                        : 'bg-surface text-ink-mute border border-line'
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

                                    <p className="text-base font-extrabold text-ink mt-4">
                                        Total paid ₹{confirmedKOT.total}
                                    </p>
                                    <button onClick={startNewOrder} className="btn btn-success w-full mt-5">
                                        Start a new order
                                    </button>
                                </div>
                            ) : cart.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center gap-3">
                                    <ShoppingCart size={44} className="text-ink-mute opacity-30" />
                                    <p className="text-sm text-ink-soft">
                                        Your order is empty.<br />Add something from the menu.
                                    </p>
                                </div>
                            ) : (
                                <>
                                    <div className="space-y-3">
                                        {cart.map((item, i) => (
                                            <div key={i} className="card p-4 flex items-center gap-3">
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-bold text-ink truncate">{item.item}</p>
                                                    <p className="text-xs text-ink-mute">₹{item.price} each</p>
                                                </div>
                                                <div className="flex items-center gap-1 bg-sand rounded-lg p-0.5 border border-line">
                                                    <button onClick={() => updateQty(i, item.qty - 1)} aria-label="Decrease"
                                                        className="w-7 h-7 rounded-md flex items-center justify-center text-ink-soft hover:bg-surface transition-colors">
                                                        <Minus size={13} />
                                                    </button>
                                                    <span className="w-5 text-center text-sm font-bold text-ink">{item.qty}</span>
                                                    <button onClick={() => updateQty(i, item.qty + 1)} aria-label="Increase"
                                                        className="w-7 h-7 rounded-md flex items-center justify-center text-ink-soft hover:bg-surface transition-colors">
                                                        <Plus size={13} />
                                                    </button>
                                                </div>
                                                <p className="font-extrabold text-ink w-16 text-right text-sm">
                                                    ₹{item.price * item.qty}
                                                </p>
                                            </div>
                                        ))}
                                    </div>

                                    {/* Upsell */}
                                    {upsells.length > 0 && (
                                        <div className="card p-5 border-saffron/40 bg-saffron-soft">
                                            <div className="flex items-center gap-2 mb-3">
                                                <Sparkles size={15} className="text-saffron-dark" />
                                                <h3 className="text-xs font-extrabold text-saffron-dark uppercase tracking-wider">
                                                    Complete your meal
                                                </h3>
                                            </div>
                                            {upsells.map((u, i) => (
                                                <div key={i} className="mb-3 last:mb-0">
                                                    <p className="text-sm text-ink-soft mb-2.5">{u.message}</p>
                                                    <div className="flex flex-wrap gap-2">
                                                        {u.items.map((item, j) => (
                                                            <button key={j} onClick={() => addUpsell(item)}
                                                                className="text-xs px-3 py-2 rounded-xl font-bold inline-flex items-center gap-1.5 bg-surface border border-saffron/40 text-saffron-dark hover:bg-saffron hover:text-white transition-all">
                                                                <Plus size={12} /> {item}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}

                                    {/* Bill */}
                                    <div className="card p-5 space-y-2.5">
                                        <div className="flex justify-between text-sm text-ink-soft">
                                            <span>Subtotal</span><span>₹{cartTotal}</span>
                                        </div>
                                        <div className="flex justify-between text-sm text-ink-soft">
                                            <span>GST (5%)</span><span>₹{cartTax}</span>
                                        </div>
                                        <div className="border-t border-line pt-2.5 flex justify-between text-lg font-extrabold text-ink">
                                            <span>Total</span><span className="text-clay">₹{finalTotal}</span>
                                        </div>
                                    </div>
                                </>
                            )}
                        </div>

                        {/* Checkout */}
                        {cart.length > 0 && !confirmedKOT && (
                            <div className="p-5 border-t border-line bg-surface space-y-3">
                                <div className="grid grid-cols-2 gap-2.5">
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
                                <button onClick={confirmOrder} disabled={isProcessing}
                                    className="btn btn-primary w-full py-4 text-base">
                                    {isProcessing ? 'Placing order…' : <>Checkout · ₹{finalTotal} <ArrowRight size={17} /></>}
                                </button>
                                {message && <p className="text-xs text-center text-chili mt-1 font-medium">{message}</p>}
                            </div>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
