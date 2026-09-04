import React, { useEffect, useState, useContext } from 'react';
import {
    BarChart, Bar, PieChart, Pie, Cell,
    Tooltip, ResponsiveContainer, XAxis, YAxis, CartesianGrid, AreaChart, Area
} from 'recharts';
import { TrendingUp, ShoppingBag, IndianRupee, Award, Zap, Store, AlertCircle } from 'lucide-react';
import { analytics } from '../api';
import { AuthContext } from '../context/AuthContext';
import { motion } from 'framer-motion';

// Warm, food-friendly categorical palette
const COLORS = ['#C0472F', '#E08A3C', '#2F7D5B', '#3B5BA5', '#7A4E7F', '#C9A227', '#5B8C7B', '#A65B3E'];

const containerVariants = {
    hidden: { opacity: 0 },
    visible: { opacity: 1, transition: { staggerChildren: 0.08, delayChildren: 0.1 } }
};

const itemVariants = {
    hidden: { opacity: 0, y: 16 },
    visible: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 300, damping: 30 } }
};

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
const lakh = (n) => `₹${((Number(n) || 0) / 100000).toFixed(1)}L`;

function KPICard({ icon, label, value, sub, color, benchmark }) {
    return (
        <motion.div variants={itemVariants} className="card-accent kpi-hover p-6 pl-7 flex items-start gap-4">
            <div className="w-12 h-12 rounded-2xl flex items-center justify-center flex-shrink-0"
                style={{ background: `${color}14`, border: `1px solid ${color}2e` }}>
                <span style={{ color }}>{icon}</span>
            </div>
            <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 mb-1">
                    <p className="eyebrow">{label}</p>
                    {benchmark && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-sand text-ink-mute border border-line font-bold uppercase tracking-wider whitespace-nowrap">
                            Mkt {benchmark}
                        </span>
                    )}
                </div>
                <p className="text-3xl font-extrabold text-ink tracking-tight">{value}</p>
                {sub && (
                    <p className="text-xs font-medium text-ink-mute mt-1 flex items-center gap-1">
                        <Zap size={10} className="text-saffron" /> {sub}
                    </p>
                )}
            </div>
        </motion.div>
    );
}

const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        return (
            <div className="card p-3" style={{ boxShadow: 'var(--shadow-lift)' }}>
                {label && <p className="eyebrow mb-1">{label}</p>}
                {payload.map((p, i) => (
                    <p key={i} style={{ color: p.color || p.payload?.fill }} className="font-bold text-sm">
                        {p.name}: {inr(Math.round(p.value))}
                    </p>
                ))}
            </div>
        );
    }
    return null;
};

export default function Dashboard() {
    const { user } = useContext(AuthContext);
    const [kpis, setKpis] = useState(null);
    const [trends, setTrends] = useState([]);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        Promise.all([analytics.getRevenue(), analytics.getMenu(), analytics.getTrends()])
            .then(([rev, menu, trend]) => {
                setKpis(rev);
                setItems(menu.items || []);
                setTrends(trend || []);
            })
            .catch(err => setError(err.response?.data?.error || 'Could not reach the analytics engine.'))
            .finally(() => setLoading(false));
    }, []);

    const topItems = [...items]
        .sort((a, b) => (b.total_volume || 0) - (a.total_volume || 0))
        .slice(0, 5);

    const catData = items.reduce((acc, item) => {
        const cat = item.category || 'Other';
        acc[cat] = (acc[cat] || 0) + (item.total_revenue || 0);
        return acc;
    }, {});
    const pieData = Object.entries(catData)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map(([name, value]) => ({ name, value: Math.round(value) }));

    return (
        <motion.div initial="hidden" animate="visible" variants={containerVariants}
            className="px-6 md:px-8 pt-6 space-y-6 pb-16 max-w-[1600px] mx-auto">

            {/* Restaurant context bar */}
            <motion.div variants={itemVariants} className="card-warm p-6 flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-4">
                    <div className="w-12 h-12 rounded-xl bg-clay-soft flex items-center justify-center border border-clay/20">
                        <Store className="text-clay" size={22} />
                    </div>
                    <div>
                        <h2 className="text-xl font-extrabold text-ink tracking-tight">
                            {user?.restaurantName || 'Your restaurant'}
                        </h2>
                        <p className="eyebrow mt-0.5">Revenue &amp; demand intelligence</p>
                    </div>
                </div>
                <div className="text-right">
                    <p className="eyebrow mb-1.5">Benchmarking</p>
                    <span className="badge badge-star">Market data active</span>
                </div>
            </motion.div>

            {error && (
                <motion.div variants={itemVariants}
                    className="card p-4 flex items-center gap-3 border-chili/30 bg-chili-soft">
                    <AlertCircle size={18} className="text-chili flex-shrink-0" />
                    <p className="text-sm font-medium text-chili">{error}</p>
                </motion.div>
            )}

            {/* KPI Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
                {loading ? (
                    [...Array(4)].map((_, i) => <div key={i} className="skeleton h-[120px]" />)
                ) : kpis ? (
                    <>
                        <KPICard icon={<IndianRupee size={22} />}
                            label="Store revenue"
                            value={lakh(kpis.total_revenue)}
                            sub="Actual performance"
                            benchmark={lakh(kpis.market_avg_revenue)}
                            color="#C0472F" />

                        <KPICard icon={<TrendingUp size={22} />}
                            label="Est. profit"
                            value={lakh(kpis.total_profit)}
                            sub={`${kpis.overall_margin_pct}% margin`}
                            benchmark={`${Math.round(kpis.market_margin_pct || 0)}%`}
                            color="#2F7D5B" />

                        <KPICard icon={<ShoppingBag size={22} />}
                            label="Avg order value"
                            value={inr(Math.round(kpis.avg_order_value || 0))}
                            sub="Gross ÷ orders"
                            color="#E08A3C" />

                        <KPICard icon={<Award size={22} />}
                            label="Orders"
                            value={Number(kpis.total_orders || 0).toLocaleString('en-IN')}
                            sub="Demand velocity"
                            color="#3B5BA5" />
                    </>
                ) : null}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Revenue trend */}
                <motion.div variants={itemVariants} className="card p-7 lg:col-span-2">
                    <div className="flex items-start justify-between mb-7 flex-wrap gap-3">
                        <div>
                            <p className="eyebrow">Contextual growth</p>
                            <h3 className="text-lg font-bold text-ink mt-0.5">Projected growth path</h3>
                        </div>
                        <div className="flex gap-4">
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-soft">
                                <span className="w-2 h-2 rounded-full bg-clay" /> Revenue
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] font-bold text-ink-soft">
                                <span className="w-2 h-2 rounded-full bg-basil" /> Profit
                            </div>
                        </div>
                    </div>

                    {loading ? (
                        <div className="skeleton h-[260px]" />
                    ) : trends.length > 0 ? (
                        <ResponsiveContainer width="100%" height={260}>
                            <AreaChart data={trends} margin={{ top: 4, right: 4, left: 4, bottom: 0 }}>
                                <defs>
                                    <linearGradient id="colorRev" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#C0472F" stopOpacity={0.22} />
                                        <stop offset="100%" stopColor="#C0472F" stopOpacity={0} />
                                    </linearGradient>
                                    <linearGradient id="colorProf" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="0%" stopColor="#2F7D5B" stopOpacity={0.18} />
                                        <stop offset="100%" stopColor="#2F7D5B" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="4 4" stroke="#EDE3D4" vertical={false} />
                                <XAxis dataKey="date" hide />
                                <YAxis hide domain={['auto', 'auto']} />
                                <Tooltip content={<CustomTooltip />} />
                                <Area type="monotone" dataKey="revenue" name="Revenue" stroke="#C0472F"
                                    strokeWidth={2.5} fill="url(#colorRev)" animationDuration={1200} />
                                <Area type="monotone" dataKey="profit" name="Profit" stroke="#2F7D5B"
                                    strokeWidth={2} fill="url(#colorProf)" animationDuration={1200} />
                            </AreaChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-[260px] flex items-center justify-center text-ink-mute text-sm">
                            No trend data available yet.
                        </div>
                    )}
                </motion.div>

                {/* Category mix */}
                <motion.div variants={itemVariants} className="card p-7">
                    <p className="eyebrow mb-1">Category strength</p>
                    <h3 className="text-lg font-bold text-ink mb-4">Revenue mix</h3>

                    {loading ? (
                        <div className="skeleton h-[220px]" />
                    ) : pieData.length > 0 ? (
                        <ResponsiveContainer width="100%" height={220}>
                            <PieChart>
                                <Pie data={pieData} cx="50%" cy="50%" innerRadius={56} outerRadius={84}
                                    dataKey="value" nameKey="name" paddingAngle={3} stroke="#fff" strokeWidth={2}
                                    animationDuration={1200}>
                                    {pieData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                                </Pie>
                                <Tooltip content={<CustomTooltip />} />
                            </PieChart>
                        </ResponsiveContainer>
                    ) : (
                        <div className="h-[220px] flex items-center justify-center text-ink-mute text-sm">
                            No category data.
                        </div>
                    )}

                    <div className="mt-5 grid grid-cols-2 gap-x-3 gap-y-2">
                        {pieData.slice(0, 6).map((d, i) => (
                            <div key={i} className="flex items-center gap-2 min-w-0">
                                <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: COLORS[i % COLORS.length] }} />
                                <span className="text-[11px] font-semibold text-ink-soft truncate">{d.name}</span>
                            </div>
                        ))}
                    </div>
                </motion.div>
            </div>

            {/* Top performers */}
            <motion.div variants={itemVariants} className="card p-7">
                <p className="eyebrow">Best sellers</p>
                <h3 className="text-lg font-bold text-ink mt-0.5 mb-6">Top 5 dishes by order volume</h3>

                {loading ? (
                    <div className="skeleton h-[250px]" />
                ) : topItems.length > 0 ? (
                    <ResponsiveContainer width="100%" height={250}>
                        <BarChart data={topItems} layout="vertical" margin={{ left: 8, right: 24 }}>
                            <XAxis type="number" hide />
                            <YAxis type="category" dataKey="item_name" width={150} tickLine={false} axisLine={false}
                                tick={{ fill: '#6B5749', fontSize: 12, fontWeight: 600 }} />
                            <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(224,138,60,0.06)' }} />
                            <Bar dataKey="total_volume" name="Order volume" radius={[0, 6, 6, 0]} barSize={22}
                                animationDuration={1200}>
                                {topItems.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                ) : (
                    <div className="h-[250px] flex items-center justify-center text-ink-mute text-sm">
                        No dish-level data for this restaurant yet.
                    </div>
                )}
            </motion.div>
        </motion.div>
    );
}
