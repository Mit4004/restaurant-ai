import React, { useEffect, useState, useCallback, useContext } from 'react';
import {
    ClipboardList, RefreshCw, Mic, Monitor, Clock,
    CheckCircle, ChefHat, Utensils, Eye, Printer, XCircle
} from 'lucide-react';
import { orders as ordersApi } from '../api';
import { AuthContext } from '../context/AuthContext';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const STATUS_META = {
    CONFIRMED: { color: '#3B5BA5', soft: '#E9EDF7', label: 'Confirmed', Icon: CheckCircle },
    PREPARING: { color: '#E08A3C', soft: '#FDF1E2', label: 'Preparing', Icon: ChefHat },
    READY:     { color: '#2F7D5B', soft: '#E6F2EC', label: 'Ready',     Icon: Utensils },
    SERVED:    { color: '#7A4E7F', soft: '#F3ECF4', label: 'Served',    Icon: CheckCircle },
    CANCELLED: { color: '#B03A2E', soft: '#FBE9E7', label: 'Cancelled', Icon: XCircle },
};

const STATUS_FLOW = ['CONFIRMED', 'PREPARING', 'READY', 'SERVED'];

function StatusBadge({ status }) {
    const meta = STATUS_META[status] || STATUS_META.CONFIRMED;
    const { Icon } = meta;
    return (
        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border"
            style={{ background: meta.soft, color: meta.color, borderColor: `${meta.color}33` }}>
            <Icon size={10} /> {meta.label}
        </span>
    );
}

function SourceBadge({ source }) {
    const isVoice = source === 'VOICE_ORDER';
    const isKiosk = source === 'KIOSK_ORDER';
    const meta = isVoice
        ? { color: '#C0472F', soft: '#FBEAE5', label: 'Voice', Icon: Mic }
        : isKiosk
            ? { color: '#E08A3C', soft: '#FDF1E2', label: 'Kiosk', Icon: Monitor }
            : { color: '#6B5749', soft: '#F3EBDF', label: 'POS', Icon: Monitor };
    const { Icon } = meta;

    return (
        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-bold uppercase tracking-wider border"
            style={{ background: meta.soft, color: meta.color, borderColor: `${meta.color}33` }}>
            <Icon size={10} /> {meta.label}
        </span>
    );
}

function OrderCard({ order, onStatusChange, onViewKOT, isSelected }) {
    const elapsed = Math.round((Date.now() - new Date(order.timestamp)) / 60000);
    const idx = STATUS_FLOW.indexOf(order.status);
    const nextStatus = idx >= 0 ? STATUS_FLOW[idx + 1] : null;
    const nextMeta = nextStatus ? STATUS_META[nextStatus] : null;

    return (
        <div className={`card overflow-hidden transition-all ${isSelected ? 'border-saffron shadow-lift' : ''}`}>
            {/* Header */}
            <div className="px-5 py-3 border-b border-line bg-sand flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2.5 flex-wrap">
                    <span className="text-sm font-extrabold text-ink">{order.order_id}</span>
                    <SourceBadge source={order.source} />
                    <StatusBadge status={order.status} />
                </div>
                <div className="flex items-center gap-2 text-[11px] text-ink-mute font-medium">
                    <Clock size={11} />
                    {!Number.isFinite(elapsed) || elapsed < 1 ? 'Just now' : `${elapsed}m ago`}
                    <span className="text-line">·</span>
                    <span className="text-ink-soft font-semibold">{order.table_number}</span>
                    <span className="text-line">·</span>
                    {order.customer_name}
                </div>
            </div>

            {/* Items */}
            <div className="px-5 py-4 space-y-1.5">
                {order.items.map((item, i) => (
                    <div key={i} className="flex justify-between text-sm">
                        <span className="text-ink-soft">
                            <span className="font-bold text-ink">{item.qty}×</span> {item.item}
                        </span>
                        <span className="text-ink-mute font-medium">₹{item.price * item.qty}</span>
                    </div>
                ))}
            </div>

            {/* Footer */}
            <div className="px-5 py-3 border-t border-line bg-sand flex items-center justify-between gap-3">
                <div>
                    <span className="text-[10px] uppercase tracking-wider font-bold text-ink-mute mr-2">Total</span>
                    <span className="font-extrabold text-ink">₹{order.total}</span>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => onViewKOT(order.order_id)} className="btn btn-ghost text-xs py-1.5 px-3">
                        <Eye size={12} /> KOT
                    </button>
                    {nextStatus && (
                        <button onClick={() => onStatusChange(order.order_id, nextStatus)}
                            className="inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-xl font-bold transition-all hover:brightness-95"
                            style={{ background: nextMeta.soft, border: `1px solid ${nextMeta.color}40`, color: nextMeta.color }}>
                            Mark {nextMeta.label.toLowerCase()}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function OrderMonitor() {
    const { user } = useContext(AuthContext);
    const [orderList, setOrderList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedKOT, setSelectedKOT] = useState(null);
    const [kotLoading, setKotLoading] = useState(false);
    const [filterStatus, setFilterStatus] = useState('All');
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [streamMode, setStreamMode] = useState('sse');

    const fetchOrders = useCallback(() => {
        ordersApi.getAll()
            .then(data => { setOrderList(data || []); setLoading(false); })
            .catch(() => setLoading(false));
    }, []);

    useEffect(() => {
        fetchOrders();
        if (!autoRefresh) {
            setStreamMode('off');
            return;
        }

        let pollInterval = null;
        let es = null;

        const startPolling = () => {
            setStreamMode('polling');
            if (!pollInterval) {
                pollInterval = setInterval(fetchOrders, 15000);
            }
        };

        const handleIncoming = (event) => {
            try {
                const payload = JSON.parse(event.data);
                const incoming = payload?.order || payload;
                if (incoming && incoming.order_id) {
                    setOrderList(prev => {
                        const exists = prev.some(o => o.order_id === incoming.order_id);
                        return exists
                            ? prev.map(o => (o.order_id === incoming.order_id ? { ...o, ...incoming } : o))
                            : [incoming, ...prev];
                    });
                    setSelectedKOT(prev =>
                        prev && prev.order_id === incoming.order_id
                            ? { ...prev, status: incoming.status }
                            : prev
                    );
                } else if (payload?.type !== 'connected' && payload?.type !== 'ping') {
                    fetchOrders();
                }
            } catch {
                // Ignore keepalive / non-JSON comments
            }
        };

        const token = localStorage.getItem('token');
        if (typeof EventSource !== 'undefined' && token) {
            const url = `${API_URL}/orders/stream?token=${encodeURIComponent(token)}`;
            es = new EventSource(url);
            es.onopen = () => setStreamMode('sse');
            es.onmessage = handleIncoming;
            es.addEventListener('order_created', handleIncoming);
            es.addEventListener('order_updated', handleIncoming);
            es.addEventListener('status_updated', handleIncoming);
            es.onerror = () => {
                es.close();
                es = null;
                startPolling();
            };
        } else {
            startPolling();
        }

        return () => {
            if (es) es.close();
            if (pollInterval) clearInterval(pollInterval);
        };
    }, [fetchOrders, autoRefresh]);

    const handleStatusChange = async (orderId, newStatus) => {
        // Optimistic update, rolled back if the server rejects it
        const previous = orderList;
        setOrderList(prev => prev.map(o => o.order_id === orderId ? { ...o, status: newStatus } : o));
        try {
            await ordersApi.setStatus(orderId, newStatus);
        } catch {
            setOrderList(previous);
        }
    };

    const handleViewKOT = async (orderId) => {
        setKotLoading(true);
        try {
            setSelectedKOT(await ordersApi.getKOT(orderId));
        } catch {
            setSelectedKOT(null);
        } finally {
            setKotLoading(false);
        }
    };

    const filtered = filterStatus === 'All' ? orderList : orderList.filter(o => o.status === filterStatus);
    const counts = STATUS_FLOW.reduce((acc, s) => {
        acc[s] = orderList.filter(o => o.status === s).length;
        return acc;
    }, {});

    return (
        <div className="px-6 md:px-8 pt-6 pb-16 max-w-[1600px] mx-auto space-y-6">
            {/* Header */}
            <div className="flex items-end justify-between flex-wrap gap-4">
                <div>
                    <h2 className="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2.5">
                        <ClipboardList className="text-clay" size={24} /> Order monitor
                    </h2>
                    <p className="text-sm text-ink-soft mt-1">
                        Live feed of voice, kiosk and POS orders for{' '}
                        <span className="font-bold text-ink">{user?.restaurantName || 'Standard Restaurant'}</span>.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    {streamMode === 'sse' && (
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-basil bg-basil-soft px-2.5 py-1 rounded-full border border-basil/25">
                            <span className="w-2 h-2 rounded-full bg-basil animate-pulse" />
                            Live stream
                        </span>
                    )}
                    {streamMode === 'polling' && (
                        <span className="text-[11px] font-semibold text-ink-mute bg-sand px-2.5 py-1 rounded-full border border-line">
                            Polling (15s)
                        </span>
                    )}
                    <label className="flex items-center gap-2 text-xs font-semibold text-ink-soft cursor-pointer select-none">
                        <input type="checkbox" checked={autoRefresh}
                            onChange={e => setAutoRefresh(e.target.checked)}
                            className="w-4 h-4 rounded accent-[#C0472F]" />
                        Auto-refresh
                    </label>
                    <button onClick={fetchOrders} className="btn btn-ghost">
                        <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
                    </button>
                </div>
            </div>

            {/* Status summary — doubles as filter */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {STATUS_FLOW.map(status => {
                    const meta = STATUS_META[status];
                    const isActive = filterStatus === status;
                    const { Icon } = meta;
                    return (
                        <button key={status}
                            onClick={() => setFilterStatus(isActive ? 'All' : status)}
                            className="card kpi-hover p-5 flex items-center gap-3.5 text-left"
                            style={isActive ? { borderColor: meta.color, background: meta.soft } : undefined}>
                            <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                                style={{ background: `${meta.color}18`, color: meta.color }}>
                                <Icon size={18} />
                            </div>
                            <div>
                                <p className="eyebrow">{meta.label}</p>
                                <p className="text-2xl font-extrabold" style={{ color: meta.color }}>
                                    {counts[status] || 0}
                                </p>
                            </div>
                        </button>
                    );
                })}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
                {/* Orders feed */}
                <div className="xl:col-span-2 space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="eyebrow flex items-center gap-2">
                            <ClipboardList size={13} className="text-clay" />
                            Orders {filterStatus !== 'All' && <span className="text-clay">· {filterStatus}</span>}
                        </h3>
                        <span className="text-xs text-ink-mute font-medium">{filtered.length} shown</span>
                    </div>

                    {loading ? (
                        <div className="space-y-4">
                            {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-44" />)}
                        </div>
                    ) : filtered.length === 0 ? (
                        <div className="card p-16 text-center space-y-3">
                            <ClipboardList size={36} className="mx-auto text-ink-mute opacity-40" />
                            <p className="text-sm text-ink-soft font-medium">
                                {filterStatus !== 'All' && orderList.length > 0
                                    ? `No orders in ${filterStatus} (${orderList.length} total in other statuses).`
                                    : 'No orders in this status.'}
                            </p>
                            {filterStatus !== 'All' && orderList.length > 0 && (
                                <button onClick={() => setFilterStatus('All')} className="btn btn-ghost text-xs">
                                    Show all {orderList.length} orders
                                </button>
                            )}
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {filtered.map(order => (
                                <OrderCard key={order.order_id} order={order}
                                    onStatusChange={handleStatusChange}
                                    onViewKOT={handleViewKOT}
                                    isSelected={selectedKOT?.order_id === order.order_id} />
                            ))}
                        </div>
                    )}
                </div>

                {/* KOT panel */}
                <div className="space-y-4">
                    <h3 className="eyebrow flex items-center gap-2">
                        <ChefHat size={13} className="text-clay" /> Kitchen order ticket
                    </h3>

                    {kotLoading ? (
                        <div className="skeleton h-96" />
                    ) : selectedKOT ? (
                        <div className="card overflow-hidden xl:sticky xl:top-24 kot-printable">
                            <div className="px-5 py-4 border-b border-line bg-saffron-soft flex items-start justify-between gap-3">
                                <div>
                                    <p className="text-xs font-extrabold text-saffron-dark uppercase tracking-wider">
                                        {selectedKOT.kot_id}
                                    </p>
                                    <p className="text-ink-soft text-sm mt-0.5">
                                        {selectedKOT.order_id} · Table {selectedKOT.table_number}
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="btn btn-ghost text-xs py-1.5 px-2.5 no-print">
                                    <Printer size={13} /> Print KOT
                                </button>
                            </div>

                            <div className="p-5 space-y-4">
                                <div className="space-y-2">
                                    {selectedKOT.items.map((item, i) => (
                                        <div key={i} className="flex justify-between text-sm">
                                            <span className="text-ink font-semibold">{item.qty}× {item.item}</span>
                                            <span className="text-ink-mute">₹{item.subtotal}</span>
                                        </div>
                                    ))}
                                </div>

                                <div className="border-t border-line pt-3 space-y-1 text-xs">
                                    <div className="flex justify-between text-ink-mute">
                                        <span>Subtotal</span><span>₹{selectedKOT.subtotal}</span>
                                    </div>
                                    <div className="flex justify-between text-ink-mute">
                                        <span>GST (5%)</span><span>₹{selectedKOT.tax}</span>
                                    </div>
                                    <div className="flex justify-between font-extrabold text-sm text-ink pt-1.5">
                                        <span>Total</span>
                                        <span className="text-clay">₹{selectedKOT.total}</span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between pt-1">
                                    <StatusBadge status={selectedKOT.status} />
                                    <span className="text-[11px] text-ink-mute">
                                        {new Date(selectedKOT.printed_at).toLocaleTimeString()}
                                    </span>
                                </div>
                            </div>
                        </div>
                    ) : (
                        <div className="card p-10 text-center">
                            <ChefHat size={32} className="mx-auto mb-3 text-ink-mute opacity-40" />
                            <p className="text-sm text-ink-soft">
                                Select <span className="font-semibold text-ink">KOT</span> on any order to see its ticket.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
