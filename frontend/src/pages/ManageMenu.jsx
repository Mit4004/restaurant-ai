import React, { useState, useEffect } from 'react';
import { menu } from '../api';
import { Plus, Trash2, CheckCircle, Package, IndianRupee, Tag, Settings, AlertCircle, Pencil, X } from 'lucide-react';

const CATEGORIES = ['Pizza', 'Burger', 'Sides', 'Beverage', 'Dessert', 'Starter', 'Pasta', 'Indian'];

const EMPTY_FORM = { name: '', category: 'Pizza', price: '', cost: '' };

export default function ManageMenu() {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);
    const [formError, setFormError] = useState('');

    const [newItem, setNewItem] = useState(EMPTY_FORM);
    const [isSubmitting, setIsSubmitting] = useState(false);

    const [editingItem, setEditingItem] = useState(null);
    const [editError, setEditError] = useState('');
    const [isUpdating, setIsUpdating] = useState(false);

    useEffect(() => { loadMenu(); }, []);

    const loadMenu = async () => {
        try {
            setLoading(true);
            setError(null);
            const data = await menu.getAll();
            setItems(Array.isArray(data) ? data : []);
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to load menu. Is the backend running?');
        } finally {
            setLoading(false);
        }
    };

    const handleAddItem = async (e) => {
        e.preventDefault();
        setFormError('');

        const price = Number(newItem.price);
        const cost = Number(newItem.cost);

        if (!newItem.name.trim()) return setFormError('Give the dish a name.');
        if (!(price > 0)) return setFormError('Selling price must be greater than zero.');
        if (!(cost >= 0)) return setFormError('Cost must be zero or more.');
        if (cost >= price) return setFormError('Cost is at or above the selling price — this dish would lose money.');

        try {
            setIsSubmitting(true);
            const response = await menu.create({
                name: newItem.name.trim(),
                category: newItem.category,
                price,
                cost,
            });

            if (response.success) {
                setItems(prev => [...prev, response.item]);
                setNewItem(EMPTY_FORM);
            }
        } catch (err) {
            setFormError(err.response?.data?.error || 'Failed to add item.');
        } finally {
            setIsSubmitting(false);
        }
    };

    const handleDeleteItem = async (id, name) => {
        if (!window.confirm(`Permanently delete "${name}" from the menu?`)) return;

        try {
            const response = await menu.delete(id);
            if (response.success) {
                setItems(prev => prev.filter(i => i.id !== id));
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Failed to delete item.');
        }
    };

    const startEditItem = (item) => {
        setEditError('');
        setEditingItem({
            id: item.id,
            name: item.name,
            category: item.category || 'Indian',
            price: String(item.price),
            cost: String(item.cost ?? 0),
        });
    };

    const handleUpdateItem = async (e) => {
        e.preventDefault();
        if (!editingItem) return;
        setEditError('');

        const price = Number(editingItem.price);
        const cost = Number(editingItem.cost);

        if (!editingItem.name.trim()) return setEditError('Give the dish a name.');
        if (!(price > 0)) return setEditError('Selling price must be greater than zero.');
        if (!(cost >= 0)) return setEditError('Cost must be zero or more.');
        if (cost >= price) return setEditError('Cost is at or above the selling price — this dish would lose money.');

        try {
            setIsUpdating(true);
            const response = await menu.update(editingItem.id, {
                name: editingItem.name.trim(),
                category: editingItem.category,
                price,
                cost,
            });

            if (response.success && response.item) {
                setItems(prev => prev.map(i => (i.id === editingItem.id ? response.item : i)));
                setEditingItem(null);
            }
        } catch (err) {
            setEditError(err.response?.data?.error || 'Failed to update item.');
        } finally {
            setIsUpdating(false);
        }
    };

    // Newest first, without mutating state
    const displayItems = [...items].reverse();

    const marginPct = (item) =>
        item.price > 0 ? Math.round(((item.price - item.cost) / item.price) * 100) : 0;

    return (
        <div className="px-6 md:px-8 pt-6 pb-16 max-w-[1400px] mx-auto space-y-6">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-extrabold text-ink tracking-tight flex items-center gap-2.5">
                    <Settings className="text-clay" size={24} /> Menu setup
                </h1>
                <p className="text-sm text-ink-soft mt-1">
                    Add or remove dishes. Changes sync straight to the Voice Copilot and the kiosk menu.
                </p>
            </div>

            {error && (
                <div className="card p-4 bg-chili-soft border-chili/30 flex items-center gap-3">
                    <AlertCircle size={18} className="text-chili flex-shrink-0" />
                    <p className="text-sm font-medium text-chili">{error}</p>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Add form */}
                <div className="lg:col-span-1">
                    <div className="card p-6 lg:sticky lg:top-24">
                        <h2 className="text-base font-bold text-ink mb-5 flex items-center gap-2">
                            <Plus size={17} className="text-clay" /> Add a dish
                        </h2>

                        <form onSubmit={handleAddItem} className="space-y-4">
                            <div>
                                <label className="eyebrow block mb-1.5">Dish name</label>
                                <div className="relative">
                                    <Package size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" />
                                    <input type="text" required placeholder="e.g. Tandoori Soya Chaap"
                                        value={newItem.name}
                                        onChange={e => setNewItem({ ...newItem, name: e.target.value })}
                                        className="field pl-10" />
                                </div>
                            </div>

                            <div>
                                <label className="eyebrow block mb-1.5">Category</label>
                                <div className="relative">
                                    <Tag size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" />
                                    <select value={newItem.category}
                                        onChange={e => setNewItem({ ...newItem, category: e.target.value })}
                                        className="field pl-10">
                                        {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                    </select>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="eyebrow block mb-1.5">Sell at</label>
                                    <div className="relative">
                                        <IndianRupee size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" />
                                        <input type="number" required min="1" placeholder="150"
                                            value={newItem.price}
                                            onChange={e => setNewItem({ ...newItem, price: e.target.value })}
                                            className="field pl-10" />
                                    </div>
                                </div>
                                <div>
                                    <label className="eyebrow block mb-1.5">Costs you</label>
                                    <div className="relative">
                                        <IndianRupee size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-mute" />
                                        <input type="number" required min="0" placeholder="80"
                                            value={newItem.cost}
                                            onChange={e => setNewItem({ ...newItem, cost: e.target.value })}
                                            className="field pl-10" />
                                    </div>
                                </div>
                            </div>

                            {newItem.price > 0 && newItem.cost !== '' && Number(newItem.cost) < Number(newItem.price) && (
                                <div className="bg-basil-soft border border-basil/20 rounded-xl px-3.5 py-2.5">
                                    <p className="text-xs font-semibold text-basil">
                                        Margin: {Math.round(((newItem.price - newItem.cost) / newItem.price) * 100)}%
                                        <span className="font-normal text-ink-soft"> · ₹{newItem.price - newItem.cost} per plate</span>
                                    </p>
                                </div>
                            )}

                            {formError && (
                                <p className="text-xs font-medium text-chili bg-chili-soft border border-chili/20 rounded-xl px-3.5 py-2.5">
                                    {formError}
                                </p>
                            )}

                            <button type="submit" disabled={isSubmitting} className="btn btn-primary w-full">
                                <CheckCircle size={16} />
                                {isSubmitting ? 'Saving…' : 'Add to menu'}
                            </button>
                        </form>
                    </div>
                </div>

                {/* Catalog */}
                <div className="lg:col-span-2">
                    <div className="card overflow-hidden flex flex-col" style={{ height: '72vh' }}>
                        <div className="px-6 py-4 border-b border-line flex items-center justify-between bg-sand">
                            <h3 className="text-sm font-bold text-ink flex items-center gap-2">
                                <Package size={16} className="text-clay" /> Current menu
                            </h3>
                            <span className="text-xs font-semibold text-ink-mute px-2.5 py-1 rounded-lg bg-surface border border-line">
                                {items.length} {items.length === 1 ? 'dish' : 'dishes'}
                            </span>
                        </div>

                        <div className="flex-1 overflow-auto p-3 space-y-2">
                            {loading ? (
                                [...Array(6)].map((_, i) => <div key={i} className="skeleton h-16" />)
                            ) : displayItems.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-center px-6">
                                    <Package size={36} className="text-ink-mute opacity-40 mb-3" />
                                    <p className="text-sm font-medium text-ink-soft">No dishes yet.</p>
                                    <p className="text-xs text-ink-mute mt-1">
                                        Add one on the left, or run <code className="bg-sand px-1 rounded">node scripts/seedMenu.js</code> to load the starter menu.
                                    </p>
                                </div>
                            ) : (
                                displayItems.map((item) => (
                                    <div key={item.id}
                                        className="group flex items-center justify-between gap-4 p-3.5 rounded-xl border border-line bg-surface hover:border-saffron/40 hover:bg-saffron-soft/40 transition-all">
                                        <div className="flex items-center gap-3.5 min-w-0">
                                            <div className="w-10 h-10 rounded-xl flex items-center justify-center font-extrabold text-base flex-shrink-0 bg-clay-soft text-clay">
                                                {item.name.charAt(0).toUpperCase()}
                                            </div>
                                            <div className="min-w-0">
                                                <p className="text-sm font-bold text-ink truncate">{item.name}</p>
                                                <p className="text-xs text-ink-mute">{item.category}</p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-5 flex-shrink-0">
                                            <div className="text-right">
                                                <p className="text-sm font-bold text-ink">₹{item.price}</p>
                                                <p className="text-[11px] text-ink-mute">
                                                    cost ₹{item.cost} · {marginPct(item)}% margin
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                <button
                                                    onClick={() => startEditItem(item)}
                                                    aria-label={`Edit ${item.name}`}
                                                    className="w-8 h-8 rounded-lg bg-sand text-ink-mute hover:bg-saffron-soft hover:text-saffron-dark flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 focus:opacity-100">
                                                    <Pencil size={14} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteItem(item.id, item.name)}
                                                    aria-label={`Delete ${item.name}`}
                                                    className="w-8 h-8 rounded-lg bg-sand text-ink-mute hover:bg-chili-soft hover:text-chili flex items-center justify-center transition-all opacity-0 group-hover:opacity-100 focus:opacity-100">
                                                    <Trash2 size={14} />
                                                </button>
                                            </div>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* Edit Dish Modal */}
            {editingItem && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 backdrop-blur-xs p-4">
                    <div className="card p-6 w-full max-w-md space-y-4" style={{ boxShadow: 'var(--shadow-lift)' }}>
                        <div className="flex items-center justify-between">
                            <h3 className="text-base font-bold text-ink flex items-center gap-2">
                                <Pencil size={16} className="text-clay" /> Edit dish
                            </h3>
                            <button type="button" onClick={() => setEditingItem(null)}
                                aria-label="Close edit modal"
                                className="w-8 h-8 rounded-lg bg-sand text-ink-mute hover:text-ink flex items-center justify-center">
                                <X size={15} />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateItem} className="space-y-4">
                            <div>
                                <label className="eyebrow block mb-1.5">Dish name</label>
                                <input type="text" required
                                    value={editingItem.name}
                                    onChange={e => setEditingItem({ ...editingItem, name: e.target.value })}
                                    className="field" />
                            </div>

                            <div>
                                <label className="eyebrow block mb-1.5">Category</label>
                                <select value={editingItem.category}
                                    onChange={e => setEditingItem({ ...editingItem, category: e.target.value })}
                                    className="field">
                                    {CATEGORIES.includes(editingItem.category) ? null : (
                                        <option value={editingItem.category}>{editingItem.category}</option>
                                    )}
                                    {CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="eyebrow block mb-1.5">Sell at (₹)</label>
                                    <input type="number" required min="1"
                                        value={editingItem.price}
                                        onChange={e => setEditingItem({ ...editingItem, price: e.target.value })}
                                        className="field" />
                                </div>
                                <div>
                                    <label className="eyebrow block mb-1.5">Costs you (₹)</label>
                                    <input type="number" required min="0"
                                        value={editingItem.cost}
                                        onChange={e => setEditingItem({ ...editingItem, cost: e.target.value })}
                                        className="field" />
                                </div>
                            </div>

                            {editError && (
                                <p className="text-xs font-medium text-chili bg-chili-soft border border-chili/20 rounded-xl px-3.5 py-2.5">
                                    {editError}
                                </p>
                            )}

                            <div className="flex gap-2 justify-end pt-1">
                                <button type="button" onClick={() => setEditingItem(null)} className="btn btn-ghost">
                                    Cancel
                                </button>
                                <button type="submit" disabled={isUpdating} className="btn btn-primary">
                                    <CheckCircle size={15} />
                                    {isUpdating ? 'Saving…' : 'Save changes'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
