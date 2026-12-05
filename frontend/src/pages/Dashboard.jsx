import React, { useEffect, useState, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    BarChart, Bar, PieChart, Pie, Cell,
    Tooltip, ResponsiveContainer, XAxis, YAxis, CartesianGrid, AreaChart, Area
} from 'recharts';
import { TrendingUp, ShoppingBag, IndianRupee, Award, Zap, Store, AlertCircle, ClipboardList, ArrowRight } from 'lucide-react';
import { analytics, orders as ordersApi } from '../api';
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
    const navigate = useNavigate();
    const [kpis, setKpis] = useState(null);
    const [trends, setTrends] = useState([]);
    const [items, setItems] = useState([]);
    const [liveOrders, setLiveOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        Promise.all([
            analytics.getRevenue(),
            analytics.getMenu(),
            analytics.getTrends(),
            ordersApi.getAll().catch(() => []),
        ])
            .then(([rev, menu, trend, ordersList]) => {
                setKpis(rev);
                setItems(menu.items || []);
                setTrends(trend || []);
                setLiveOrders(Array.isArray(ordersList) ? ordersList : []);
            })
            .catch(err => setError(err.response?.data?.error || 'Could not reach the analytics engine.'))
            .finally(() => setLoading(false));
    }, []);

    const NEXT_STATUS = { CONFIRMED: 'PREPARING', PREPARING: 'READY', READY: 'SERVED' };
    const handleAdvanceOrder = async (orderId, nextStatus) => {
        const prev = liveOrders;
        setLiveOrders(list => list.map(o => o.order_id === orderId ? { ...o, status: nextStatus } : o));
        try {
            await ordersApi.setStatus(orderId, nextStatus);
        } catch {
            setLiveOrders(prev);
        }
    };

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

            {/* Live MongoDB Store Pulse */}
            {!loading && kpis && (kpis.live_orders !== undefined || kpis.live_revenue !== undefined) && (
                <motion.div variants={itemVariants}
                    className="card p-4 px-6 flex items-center justify-between flex-wrap gap-4 border-basil/25 bg-basil-soft/40">
                    <div className="flex items-center gap-2.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-basil animate-pulse" />
                        <span className="text-xs font-bold uppercase tracking-wider text-basil">
                            Live store orders (MongoDB)
                        </span>
                    </div>
                    <div className="flex items-center gap-6 flex-wrap text-sm">
                        <div>
                            <span className="text-ink-mute text-xs font-semibold mr-2">Live orders</span>
                            <span className="font-extrabold text-ink">
                                {Number(kpis.live_orders || 0).toLocaleString('en-IN')}
                            </span>
                        </div>
                        <div>
                            <span className="text-ink-mute text-xs font-semibold mr-2">Live revenue</span>
                            <span className="font-extrabold text-clay">
                                {inr(kpis.live_revenue || 0)}
                            </span>
                        </div>
                        {kpis.live_profit !== undefined && (
                            <div>
                                <span className="text-ink-mute text-xs font-semibold mr-2">Live est. profit</span>
                                <span className="font-extrabold text-basil">
                                    {inr(kpis.live_profit || 0)}
                                </span>
                            </div>
                        )}
                        <button onClick={() => navigate('/orders')}
                            className="btn btn-primary text-xs py-2 px-3.5 flex items-center gap-1.5">
                            <ClipboardList size={14} /> Manage orders <ArrowRight size={13} />
                        </button>
                    </div>
                </motion.div>
            )}

            {/* Recent live orders quick-action strip */}
            {!loading && liveOrders.length > 0 && (
                <motion.div variants={itemVariants} className="card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                            <ClipboardList size={16} className="text-clay" />
                            <h3 className="text-sm font-extrabold text-ink">Incoming live orders</h3>
                        </div>
                        <button onClick={() => navigate('/orders')}
                            className="text-xs font-bold text-clay hover:underline flex items-center gap-1">
                            Open Order Monitor <ArrowRight size={12} />
                        </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                        {liveOrders.slice(0, 6).map(order => {
                            const next = NEXT_STATUS[order.status];
                            return (
                                <div key={order.order_id}
                                    className="p-3.5 rounded-xl bg-sand/70 border border-line flex flex-col justify-between gap-2.5">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-extrabold text-ink">{order.order_id}</span>
                                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-surface border border-line text-ink-soft">
                                            {order.status}
                                        </span>
                                    </div>
                                    <div className="text-xs text-ink-soft truncate">
                                        {(order.items || []).map(i => `${i.qty}× ${i.item}`).join(', ')}
                                    </div>
                                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-line/60">
                                        <span className="text-xs font-extrabold text-ink">
                                            ₹{order.total} · <span className="font-medium text-ink-mute">{order.table_number || 'Takeaway'}</span>
                                        </span>
                                        {next ? (
                                            <button onClick={() => handleAdvanceOrder(order.order_id, next)}
                                                className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-clay-soft text-clay border border-clay/25 hover:brightness-95">
                                                Mark {next.toLowerCase()}
                                            </button>
                                        ) : (
                                            <button onClick={() => navigate('/orders')}
                                                className="text-[11px] font-bold text-ink-mute hover:text-ink">
                                                View KOT
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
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
                            sub={kpis.live_revenue ? `+ ${inr(kpis.live_revenue)} live POS` : 'Actual performance'}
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
                            sub={kpis.live_orders ? `${kpis.live_orders} live POS orders` : 'Demand velocity'}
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
