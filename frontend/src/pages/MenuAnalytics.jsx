import React, { useEffect, useState } from 'react';
import { analytics } from '../api';
import { Search, Filter, ArrowUpRight, ArrowDownRight, Info, Utensils } from 'lucide-react';
import { motion } from 'framer-motion';

const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.05 } }
};

const rowVariants = {
    hidden: { opacity: 0, y: 10 },
    visible: { opacity: 1, y: 0 }
};

const BADGE_CLASS = {
    'Star': 'badge-star',
    'Plow Horse': 'badge-plow',
    'Puzzle': 'badge-puzzle',
};

export default function MenuAnalytics() {
    const [items, setItems] = useState([]);
    const [categories, setCategories] = useState(['All']);
    const [search, setSearch] = useState('');
    const [catFilter, setCatFilter] = useState('All');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        analytics.getMenu()
            .then(data => {
                const list = data.items || [];
                setItems(list);
                const itemCats = list.map(i => i.category).filter(Boolean);
                const sourceCats = itemCats.length > 0
                    ? itemCats
                    : (data.category_summary || []).map(c => c.category).filter(Boolean);
                setCategories(['All', ...new Set(sourceCats)]);
            })
            .catch(err => setError(err.response?.data?.error || 'Could not load menu analytics.'))
            .finally(() => setLoading(false));
    }, []);

    const filtered = items.filter(i =>
        (catFilter === 'All' || i.category === catFilter) &&
        (i.item_name || '').toLowerCase().includes(search.toLowerCase())
    );

    return (
        <motion.div initial="hidden" animate="visible" variants={containerVariants}
            className="px-6 md:px-8 pt-6 space-y-6 pb-16 max-w-[1600px] mx-auto">

            {/* Header */}
            <motion.div variants={rowVariants} className="flex items-end justify-between flex-wrap gap-4">
                <div>
                    <h2 className="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2.5">
                        <Utensils className="text-clay" size={24} /> Menu intelligence
                    </h2>
                    <p className="text-sm text-ink-soft mt-1">
                        Every dish scored on margin, volume and popularity — so you know what to push and what to fix.
                    </p>
                </div>
                <div className="flex items-center gap-2 text-xs font-semibold text-ink-soft bg-sand px-3.5 py-2 rounded-xl border border-line">
                    <Info size={14} className="text-saffron" />
                    <span>{filtered.length} dishes</span>
                </div>
            </motion.div>

            {error && (
                <motion.div variants={rowVariants} className="card p-4 bg-chili-soft border-chili/30">
                    <p className="text-sm font-medium text-chili">{error}</p>
                </motion.div>
            )}

            {/* Controls */}
            <motion.div variants={rowVariants} className="card p-4 flex flex-col md:flex-row gap-3">
                <div className="relative flex-1 md:max-w-sm">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" size={16} />
                    <input type="text" placeholder="Search dishes…" className="field pl-10"
                        value={search} onChange={(e) => setSearch(e.target.value)} />
                </div>
                <div className="relative">
                    <Filter className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" size={16} />
                    <select className="field pl-10 pr-8 min-w-[180px]" value={catFilter}
                        onChange={(e) => setCatFilter(e.target.value)}>
                        {categories.slice(0, 20).map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                </div>
            </motion.div>

            {/* Classification legend */}
            <motion.div variants={rowVariants} className="flex flex-wrap items-center gap-x-5 gap-y-2 px-1">
                <span className="eyebrow">Menu engineering</span>
                <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                    <span className="badge badge-star">Star</span> high margin, high volume
                </span>
                <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                    <span className="badge badge-plow">Plow Horse</span> popular, thin margin
                </span>
                <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                    <span className="badge badge-puzzle">Puzzle</span> profitable, under-ordered
                </span>
                <span className="flex items-center gap-1.5 text-xs text-ink-soft">
                    <span className="badge badge-dog">Dog</span> candidate to cut
                </span>
            </motion.div>

            {/* Table */}
            <motion.div variants={rowVariants} className="card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="tbl">
                        <thead>
                            <tr>
                                <th>Dish</th>
                                <th>Category</th>
                                <th className="text-right">Price</th>
                                <th className="text-right">Margin</th>
                                <th className="text-right">Volume</th>
                                <th className="text-center">Class</th>
                                <th className="text-right">Popularity</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                [...Array(8)].map((_, i) => (
                                    <tr key={i}><td colSpan="7" className="p-1.5"><div className="skeleton h-10" /></td></tr>
                                ))
                            ) : filtered.slice(0, 50).map((item, idx) => (
                                <tr key={`${item.item_id ?? item.item_name}-${item.category}-${idx}`}>
                                    <td>
                                        <span className="text-ink font-bold">{item.item_name}</span>
                                    </td>
                                    <td><span className="text-xs text-ink-mute">{item.category}</span></td>
                                    <td className="text-right font-bold text-ink">₹{item.selling_price}</td>
                                    <td className="text-right">
                                        <span className={`inline-flex items-center justify-end gap-1 font-semibold ${
                                            item.margin_pct > 65 ? 'text-basil' : 'text-ink-soft'}`}>
                                            {item.margin_pct}%
                                            {item.margin_pct > 65
                                                ? <ArrowUpRight size={13} />
                                                : <ArrowDownRight size={13} className="text-ink-mute" />}
                                        </span>
                                    </td>
                                    <td className="text-right text-ink-soft">{Number(item.total_volume || 0).toLocaleString('en-IN')}</td>
                                    <td className="text-center">
                                        <span className={`badge ${BADGE_CLASS[item.classification] || 'badge-dog'}`}>
                                            {item.classification}
                                        </span>
                                    </td>
                                    <td className="text-right">
                                        <div className="flex flex-col items-end gap-1">
                                            <span className="text-xs font-bold text-ink">
                                                {((item.popularity_score || 0) * 100).toFixed(1)}
                                            </span>
                                            <div className="w-14 h-1.5 bg-sand rounded-full overflow-hidden">
                                                <div className="h-full rounded-full"
                                                    style={{
                                                        width: `${Math.min(100, (item.popularity_score || 0) * 100)}%`,
                                                        background: 'linear-gradient(90deg,#E08A3C,#C0472F)'
                                                    }} />
                                            </div>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {filtered.length === 0 && !loading && (
                    <div className="p-16 text-center text-ink-mute text-sm">
                        No dishes match your filters.
                    </div>
                )}
            </motion.div>
        </motion.div>
    );
}
