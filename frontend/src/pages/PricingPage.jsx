import React, { useEffect, useState } from 'react';
import { pricing, menu as menuApi } from '../api';
import {
    TrendingUp, TrendingDown, RefreshCw, Minus, Package,
    Zap, Star, IndianRupee, ArrowRight, CheckCircle
} from 'lucide-react';
import { motion } from 'framer-motion';

const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.08 } }
};

const cardVariants = {
    hidden: { opacity: 0, y: 14 },
    visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 24 } }
};

// How each engine recommendation is presented
const ACTION_META = {
    increase: { color: '#2F7D5B', label: 'Raise price',  icon: TrendingUp,   badge: 'badge-increase' },
    decrease: { color: '#B03A2E', label: 'Lower price',  icon: TrendingDown, badge: 'badge-decrease' },
    bundle:   { color: '#7A4E7F', label: 'Bundle it',    icon: Package,      badge: 'badge-neutral' },
    maintain: { color: '#9C8877', label: 'Hold price',   icon: Minus,        badge: 'badge-neutral' },
};

const FILTERS = [
    { key: 'all',      label: 'All' },
    { key: 'increase', label: 'Raise' },
    { key: 'decrease', label: 'Lower' },
    { key: 'bundle',   label: 'Bundle' },
    { key: 'maintain', label: 'Hold' },
];

const inr = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;

const VALID_MENU_CATEGORIES = ['Pizza', 'Burger', 'Sides', 'Beverage', 'Dessert', 'Starter', 'Pasta', 'Indian'];

function normalizeMenuCategory(rawCategory = '', itemName = '') {
    const exact = VALID_MENU_CATEGORIES.find(c => c.toLowerCase() === rawCategory.trim().toLowerCase());
    if (exact) return exact;
    const text = `${rawCategory} ${itemName}`.toLowerCase();
    if (/pizza|margherita|pepperoni|farmhouse|crust|mania/.test(text)) return 'Pizza';
    if (/burger|whopper|patty/.test(text)) return 'Burger';
    if (/pasta|penne|spaghetti|mac|lasagna/.test(text)) return 'Pasta';
    if (/coke|pepsi|cola|drink|shake|coffee|tea|juice|lassi|beverage|mojito|water|soda/.test(text)) return 'Beverage';
    if (/dessert|cake|brownie|ice cream|lava|gulab|jamun|sweet|halwa|pastry|mousse/.test(text)) return 'Dessert';
    if (/starter|tikka|kebab|wings|nugget|paneer chilli|manchurian|roll|chaap/.test(text)) return 'Starter';
    if (/garlic bread|fries|dip|side|bread|taco|parcel|nachos|rings/.test(text)) return 'Sides';
    return 'Indian';
}

function StatCard({ label, value, caption, color, icon: Icon }) {
    return (
        <motion.div variants={cardVariants} className="card kpi-hover p-5">
            <div className="flex items-center justify-between mb-2">
                <p className="eyebrow">{label}</p>
                <span className="w-8 h-8 rounded-lg flex items-center justify-center"
                    style={{ background: `${color}14`, color }}>
                    <Icon size={15} />
                </span>
            </div>
            <p className="text-2xl font-extrabold text-ink">{value}</p>
            <p className="text-xs text-ink-mute mt-0.5">{caption}</p>
        </motion.div>
    );
}

export default function PricingPage() {
    const [suggestions, setSuggestions] = useState([]);
    const [menuItems, setMenuItems] = useState([]);
    const [appliedIds, setAppliedIds] = useState(() => new Set());
    const [applyingId, setApplyingId] = useState(null);
    const [filter, setFilter] = useState('all');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    const loadData = () => {
        setLoading(true);
        setError('');
        Promise.all([
            pricing.getAll(),
            menuApi.getAll().catch(() => [])
        ])
            .then(([data, mItems]) => {
                setSuggestions(data || []);
                setMenuItems(Array.isArray(mItems) ? mItems : []);
            })
            .catch(err => setError(err.response?.data?.error || 'Could not load pricing suggestions.'))
            .finally(() => setLoading(false));
    };

    useEffect(loadData, []);

    const handleApplyPrice = async (s) => {
        const targetPrice = Math.max(1, Math.round(Number(s.suggested_price) || 0));
        const key = s.item_id ?? s.item_name;
        setApplyingId(key);
        setError('');
        try {
            const existing = menuItems.find(
                m => String(m.id) === String(s.item_id) ||
                    (m.name || '').trim().toLowerCase() === (s.item_name || '').trim().toLowerCase()
            );

            if (existing) {
                const res = await menuApi.update(existing.id, { price: targetPrice });
                const updated = res?.item || { ...existing, price: targetPrice };
                setMenuItems(prev => prev.map(m => (m.id === existing.id ? updated : m)));
            } else {
                const estCost = Math.max(0, Math.min(targetPrice - 1, Math.round((s.current_price || targetPrice) * 0.5)));
                const res = await menuApi.create({
                    name: s.item_name,
                    category: normalizeMenuCategory(s.category, s.item_name),
                    price: targetPrice,
                    cost: estCost,
                });
                if (res?.item) {
                    setMenuItems(prev => [...prev, res.item]);
                }
            }

            setAppliedIds(prev => {
                const next = new Set(prev);
                next.add(key);
                return next;
            });
        } catch (err) {
            setError(err.response?.data?.error || `Failed to apply price for ${s.item_name}.`);
        } finally {
            setApplyingId(null);
        }
    };

    const filtered = filter === 'all' ? suggestions : suggestions.filter(s => s.action === filter);

    const raiseCount = suggestions.filter(s => s.action === 'increase').length;
    const lowerCount = suggestions.filter(s => s.action === 'decrease').length;
    const totalImpact = suggestions.reduce((sum, s) => sum + (s.est_profit_impact || 0), 0);

    return (
        <motion.div initial="hidden" animate="visible" variants={containerVariants}
            className="px-6 md:px-8 pt-6 space-y-6 pb-16 max-w-[1600px] mx-auto">

            {/* Header */}
            <motion.div variants={cardVariants} className="flex items-end justify-between flex-wrap gap-4">
                <div>
                    <h2 className="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2.5">
                        <IndianRupee className="text-clay" size={24} /> Price optimizer
                    </h2>
                    <p className="text-sm text-ink-soft mt-1">
                        What to charge, and why — each dish scored against demand, margin and what the market charges.
                    </p>
                </div>
                <button onClick={loadData} disabled={loading} className="btn btn-ghost">
                    <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
                    Refresh
                </button>
            </motion.div>

            {error && (
                <motion.div variants={cardVariants} className="card p-4 bg-chili-soft border-chili/30">
                    <p className="text-sm font-medium text-chili">{error}</p>
                </motion.div>
            )}

            {/* Summary stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label="Raise price" value={raiseCount} caption="Under-priced vs demand"
                    color="#2F7D5B" icon={TrendingUp} />
                <StatCard label="Lower price" value={lowerCount} caption="Priced above the market"
                    color="#B03A2E" icon={TrendingDown} />
                <StatCard label="Dishes reviewed" value={suggestions.length} caption="Top items by impact"
                    color="#E08A3C" icon={Package} />
                <StatCard label="Profit at stake" value={inr(totalImpact)} caption="If every change is applied"
                    color="#3B5BA5" icon={Zap} />
            </div>

            {/* Filters */}
            <motion.div variants={cardVariants} className="card p-2 flex items-center gap-1.5 flex-wrap">
                {FILTERS.map(f => {
                    const count = f.key === 'all'
                        ? suggestions.length
                        : suggestions.filter(s => s.action === f.key).length;
                    const isActive = filter === f.key;
                    return (
                        <button key={f.key} onClick={() => setFilter(f.key)}
                            className={`flex-1 min-w-[90px] py-2.5 px-3 rounded-xl text-xs font-bold uppercase tracking-wider transition-all ${
                                isActive
                                    ? 'bg-clay text-white shadow-sm'
                                    : 'text-ink-soft hover:bg-sand'
                            }`}>
                            {f.label}
                            <span className={`ml-1.5 font-semibold ${isActive ? 'text-white/70' : 'text-ink-mute'}`}>
                                {count}
                            </span>
                        </button>
                    );
                })}
            </motion.div>

            {/* Suggestions table */}
            <motion.div variants={cardVariants} className="card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Dish</th>
                                <th className="text-right">Now</th>
                                <th className="text-center">Recommendation</th>
                                <th className="text-right">Profit impact</th>
                                <th>Why</th>
                                <th className="text-right">Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                [...Array(6)].map((_, i) => (
                                    <tr key={i}><td colSpan="6" className="p-1.5"><div className="skeleton h-14" /></td></tr>
                                ))
                            ) : filtered.slice(0, 40).map((s, idx) => {
                                const meta = ACTION_META[s.action] || ACTION_META.maintain;
                                const ActionIcon = meta.icon;
                                const key = s.item_id ?? s.item_name;
                                const rowKey = `${key}-${s.item_name}-${idx}`;
                                const isApplied = appliedIds.has(key);
                                const isApplying = applyingId === key;
                                const roundedSuggested = Math.round(Number(s.suggested_price) || 0);
                                return (
                                    <tr key={rowKey}>
                                        <td>
                                            <div className="flex flex-col">
                                                <span className="text-ink font-bold flex items-center gap-1.5">
                                                    {s.item_name}
                                                    {s.demand_score > 0.8 && (
                                                        <Star size={11} className="text-saffron fill-saffron" />
                                                    )}
                                                </span>
                                                <span className="text-[10px] text-ink-mute uppercase tracking-wider truncate max-w-[180px]">
                                                    {s.category}
                                                </span>
                                            </div>
                                        </td>

                                        <td className="text-right">
                                            <span className="text-base font-bold text-ink-soft">₹{s.current_price}</span>
                                        </td>

                                        <td>
                                            <div className="flex items-center justify-center gap-3">
                                                <ArrowRight size={14} className="text-ink-mute flex-shrink-0" />
                                                <div className="flex flex-col items-center">
                                                    <span className="text-xl font-extrabold" style={{ color: meta.color }}>
                                                        ₹{s.suggested_price}
                                                    </span>
                                                    <span className="text-[9px] font-bold uppercase tracking-wider"
                                                        style={{ color: meta.color }}>
                                                        {meta.label}
                                                    </span>
                                                </div>
                                                <span className={`badge ${meta.badge} flex-shrink-0`}>
                                                    <ActionIcon size={10} />
                                                    {s.price_delta > 0 ? `+₹${s.price_delta}`
                                                        : s.price_delta < 0 ? `−₹${Math.abs(s.price_delta)}`
                                                        : 'same'}
                                                </span>
                                            </div>
                                        </td>

                                        <td className="text-right">
                                            <span className={`font-bold ${
                                                (s.est_profit_impact || 0) >= 0 ? 'text-basil' : 'text-chili'}`}>
                                                {(s.est_profit_impact || 0) >= 0 ? '+' : '−'}
                                                {inr(Math.abs(s.est_profit_impact))}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="flex items-start gap-2 max-w-[260px]">
                                                <Zap size={12} className="text-saffron mt-0.5 flex-shrink-0" />
                                                <p className="text-xs text-ink-soft leading-relaxed">{s.rationale}</p>
                                            </div>
                                        </td>

                                        <td className="text-right">
                                            {isApplied ? (
                                                <span className="badge badge-increase whitespace-nowrap">
                                                    <CheckCircle size={11} /> Applied
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={isApplying}
                                                    onClick={() => handleApplyPrice(s)}
                                                    className="btn btn-primary text-xs py-1.5 px-3 whitespace-nowrap">
                                                    {isApplying ? 'Applying…' : `Apply ₹${roundedSuggested}`}
                                                </button>
                                            )}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>

                {!loading && filtered.length === 0 && (
                    <div className="p-16 text-center">
                        <IndianRupee size={36} className="mx-auto mb-3 text-ink-mute opacity-40" />
                        <p className="text-sm text-ink-soft font-medium">
                            {suggestions.length === 0
                                ? 'No pricing data for this restaurant yet.'
                                : 'No dishes in this category.'}
                        </p>
                        {suggestions.length === 0 && (
                            <p className="text-xs text-ink-mute mt-1">
                                Check that your account&apos;s restaurant name matches one in the market registry.
                            </p>
                        )}
                    </div>
                )}
            </motion.div>
        </motion.div>
    );
}
