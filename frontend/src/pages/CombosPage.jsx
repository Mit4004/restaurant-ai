import React, { useEffect, useState } from 'react';
import { Layers, TrendingUp, Package, Percent, Plus, ArrowRight } from 'lucide-react';
import { combos as combosApi } from '../api';
import { motion } from 'framer-motion';

const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.06 } }
};

const cardVariants = {
    hidden: { opacity: 0, y: 14 },
    visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 260, damping: 24 } }
};

function ItemChip({ children, tone }) {
    const tones = {
        clay: 'bg-clay-soft text-clay border-clay/25',
        saffron: 'bg-saffron-soft text-saffron-dark border-saffron/30',
    };
    return (
        <span className={`text-sm font-semibold px-3 py-1.5 rounded-xl border ${tones[tone]}`}>
            {children}
        </span>
    );
}

function ComboCard({ rule, rank }) {
    const savings = Math.round((rule.original_price || 0) - (rule.combo_price || 0));

    return (
        <motion.div variants={cardVariants} className="card kpi-hover p-6">
            {/* Header */}
            <div className="flex items-start justify-between gap-3 mb-5">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl flex items-center justify-center text-sm font-extrabold text-white"
                        style={{ background: 'linear-gradient(135deg,#C0472F,#E08A3C)' }}>
                        {rank}
                    </div>
                    <div>
                        <p className="text-xs font-bold text-ink">Bought together</p>
                        <p className="text-[11px] text-ink-mute">
                            {(rule.support * 100).toFixed(1)}% of orders · {rule.lift}× lift
                        </p>
                    </div>
                </div>
                <span className="badge badge-increase whitespace-nowrap">
                    +{rule.profit_uplift_pct}% profit
                </span>
            </div>

            {/* Items */}
            <div className="flex flex-wrap items-center gap-2 mb-5">
                {rule.antecedents.map((item, i) => <ItemChip key={i} tone="clay">{item}</ItemChip>)}
                <Plus size={15} className="text-ink-mute" />
                {rule.consequents.map((item, i) => <ItemChip key={i} tone="saffron">{item}</ItemChip>)}
            </div>

            {/* Pricing strip */}
            <div className="grid grid-cols-4 gap-2 pt-4 border-t border-line">
                <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold text-ink-mute mb-0.5">Separate</p>
                    <p className="font-semibold text-ink-mute line-through text-sm">₹{Math.round(rule.original_price)}</p>
                </div>
                <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold text-ink-mute mb-0.5">Combo</p>
                    <p className="text-lg font-extrabold text-clay leading-tight">₹{Math.round(rule.combo_price)}</p>
                </div>
                <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold text-ink-mute mb-0.5">Guest saves</p>
                    <p className="font-bold text-basil text-sm">₹{savings}</p>
                </div>
                <div>
                    <p className="text-[10px] uppercase tracking-wider font-bold text-ink-mute mb-0.5">Confidence</p>
                    <p className="font-bold text-ink text-sm">{Math.round((rule.confidence || 0) * 100)}%</p>
                </div>
            </div>
        </motion.div>
    );
}

export default function CombosPage() {
    const [combos, setCombos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        combosApi.getAll()
            .then(data => setCombos(data || []))
            .catch(err => setError(err.response?.data?.error || 'Could not load combo recommendations.'))
            .finally(() => setLoading(false));
    }, []);

    const avgLift = combos.length
        ? (combos.reduce((s, c) => s + (c.lift || 0), 0) / combos.length).toFixed(1)
        : '—';
    const avgUplift = combos.length
        ? Math.round(combos.reduce((s, c) => s + (c.profit_uplift_pct || 0), 0) / combos.length)
        : 0;
    const avgSavings = combos.length
        ? Math.round(combos.reduce((s, c) => s + ((c.original_price || 0) - (c.combo_price || 0)), 0) / combos.length)
        : 0;

    const stats = [
        { icon: Layers,     label: 'Combos found',   value: combos.length,     color: '#C0472F' },
        { icon: TrendingUp, label: 'Avg lift',       value: `${avgLift}×`,     color: '#7A4E7F' },
        { icon: Package,    label: 'Avg guest save', value: `₹${avgSavings}`,  color: '#2F7D5B' },
        { icon: Percent,    label: 'Avg uplift',     value: `${avgUplift}%`,   color: '#E08A3C' },
    ];

    return (
        <motion.div initial="hidden" animate="visible" variants={containerVariants}
            className="px-6 md:px-8 pt-6 space-y-6 pb-16 max-w-[1600px] mx-auto">

            {/* Header */}
            <motion.div variants={cardVariants} className="card-warm p-6">
                <h2 className="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2.5">
                    <Layers className="text-clay" size={24} /> Combo recommendations
                </h2>
                <p className="text-sm text-ink-soft mt-1.5 max-w-2xl">
                    Market-basket analysis over real order history. These pairs already sell together —
                    bundling them lifts the check average without discounting anything guests would buy anyway.
                </p>
            </motion.div>

            {error && (
                <motion.div variants={cardVariants} className="card p-4 bg-chili-soft border-chili/30">
                    <p className="text-sm font-medium text-chili">{error}</p>
                </motion.div>
            )}

            {/* Stats */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {stats.map((s, i) => (
                    <motion.div key={i} variants={cardVariants} className="card kpi-hover p-5 flex items-center gap-3.5">
                        <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                            style={{ background: `${s.color}14`, color: s.color }}>
                            <s.icon size={18} />
                        </div>
                        <div className="min-w-0">
                            <p className="eyebrow">{s.label}</p>
                            <p className="font-extrabold text-xl text-ink">{loading ? '—' : s.value}</p>
                        </div>
                    </motion.div>
                ))}
            </div>

            {/* Combo grid */}
            {loading ? (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {[...Array(4)].map((_, i) => <div key={i} className="skeleton h-56" />)}
                </div>
            ) : combos.length === 0 ? (
                <div className="card p-16 text-center">
                    <Layers size={36} className="mx-auto mb-3 text-ink-mute opacity-40" />
                    <p className="text-sm text-ink-soft font-medium">No combo rules available.</p>
                    <p className="text-xs text-ink-mute mt-1">Run the Python ML pipeline to generate them.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {combos.map((rule, i) => <ComboCard key={i} rule={rule} rank={i + 1} />)}
                </div>
            )}
        </motion.div>
    );
}
