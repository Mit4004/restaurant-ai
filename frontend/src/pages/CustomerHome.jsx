import React, { useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, LayoutGrid, ChefHat, Sparkles, ArrowRight, Store, Check } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { menu as menuApi } from '../api';

function ChoiceCard({ onClick, icon: Icon, title, body, cta, tone }) {
    const tones = {
        clay: {
            iconBg: 'bg-clay-soft', iconFg: 'text-clay',
            hover: 'hover:border-clay/40', cta: 'text-clay',
        },
        saffron: {
            iconBg: 'bg-saffron-soft', iconFg: 'text-saffron-dark',
            hover: 'hover:border-saffron/50', cta: 'text-saffron-dark',
        },
    };
    const t = tones[tone];

    return (
        <button onClick={onClick}
            className={`card p-8 text-left flex flex-col items-start gap-5 transition-all duration-300 hover:-translate-y-1 ${t.hover}`}
            style={{ boxShadow: 'var(--shadow-card)' }}>
            <div className={`w-16 h-16 rounded-2xl ${t.iconBg} flex items-center justify-center`}>
                <Icon size={30} className={t.iconFg} />
            </div>
            <div className="flex-1">
                <h2 className="text-xl font-extrabold text-ink mb-2">{title}</h2>
                <p className="text-sm text-ink-soft leading-relaxed">{body}</p>
            </div>
            <span className={`flex items-center gap-1.5 text-sm font-bold ${t.cta}`}>
                {cta} <ArrowRight size={15} />
            </span>
        </button>
    );
}

export default function CustomerHome() {
    const navigate = useNavigate();
    const { user, selectedRestaurant, setSelectedRestaurant } = useContext(AuthContext);
    const [restaurants, setRestaurants] = useState([]);
    const [loadingStores, setLoadingStores] = useState(true);

    useEffect(() => {
        menuApi.getRestaurants()
            .then(data => {
                const list = Array.isArray(data) ? data : [];
                setRestaurants(list);
                // If user hasn't picked one yet and there is a non-default active restaurant, keep current or let them pick clearly
            })
            .catch(() => setRestaurants([{ name: 'Standard Restaurant', dish_count: 0 }]))
            .finally(() => setLoadingStores(false));
    }, []);

    const restaurantOptions = React.useMemo(() => {
        const byName = new Map();
        for (const r of restaurants) {
            if (r?.name) byName.set(r.name, r);
        }
        if (selectedRestaurant && !byName.has(selectedRestaurant)) {
            byName.set(selectedRestaurant, { name: selectedRestaurant, dish_count: 0 });
        }
        if (!byName.has('Standard Restaurant')) {
            byName.set('Standard Restaurant', { name: 'Standard Restaurant', dish_count: 0 });
        }
        return Array.from(byName.values());
    }, [restaurants, selectedRestaurant]);

    return (
        <div className="min-h-full flex flex-col items-center justify-center px-6 py-10 relative overflow-hidden">
            {/* Warm ambient wash */}
            <div className="absolute top-[-15%] left-[-10%] w-[45%] h-[45%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(224,138,60,0.20)' }} />
            <div className="absolute bottom-[-15%] right-[-10%] w-[45%] h-[45%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(192,71,47,0.14)' }} />

            <div className="relative z-10 w-full max-w-4xl flex flex-col items-center">
                {/* Hero */}
                <div className="text-center mb-8">
                    <div className="inline-flex items-center justify-center w-16 h-16 rounded-2xl mb-4"
                        style={{ background: 'linear-gradient(135deg,#C0472F,#E08A3C)', boxShadow: '0 12px 32px rgba(192,71,47,0.3)' }}>
                        <ChefHat size={32} className="text-white" />
                    </div>
                    <h1 className="text-3xl md:text-5xl font-extrabold tracking-tight text-ink">
                        {user?.name ? `Hello, ${user.name.split(' ')[0]}` : 'Welcome'}
                    </h1>
                    <p className="text-base md:text-lg text-ink-soft mt-2 max-w-xl mx-auto">
                        Pick a restaurant below, then order by voice or browse the digital menu.
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-saffron-dark bg-saffron-soft border border-saffron/30 rounded-full px-3 py-1.5 mt-4">
                        <Sparkles size={12} /> Understands English, Hindi &amp; Gujarati
                    </p>
                </div>

                {/* Step 1: Prominent Restaurant Selector */}
                <div className="card p-5 md:p-6 w-full mb-6">
                    <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
                        <div className="flex items-center gap-2.5">
                            <span className="w-7 h-7 rounded-lg bg-clay-soft text-clay flex items-center justify-center">
                                <Store size={15} />
                            </span>
                            <div>
                                <p className="eyebrow">Step 1 · Choose restaurant</p>
                                <p className="text-sm font-bold text-ink">
                                    Ordering from <span className="text-clay">{selectedRestaurant}</span>
                                </p>
                            </div>
                        </div>
                        <span className="text-xs font-semibold text-ink-mute">
                            {restaurantOptions.length} active {restaurantOptions.length === 1 ? 'store' : 'stores'}
                        </span>
                    </div>

                    {loadingStores ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {[...Array(2)].map((_, i) => <div key={i} className="skeleton h-16" />)}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                            {restaurantOptions.map(store => {
                                const isSelected = selectedRestaurant === store.name;
                                return (
                                    <button
                                        key={store.name}
                                        type="button"
                                        onClick={() => setSelectedRestaurant(store.name)}
                                        className={`p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 ${
                                            isSelected
                                                ? 'border-clay bg-clay-soft/60 shadow-sm ring-2 ring-clay/20'
                                                : 'border-line bg-surface hover:border-clay/40 hover:bg-sand/40'
                                        }`}
                                    >
                                        <div className="min-w-0">
                                            <p className={`text-sm font-extrabold truncate ${isSelected ? 'text-clay' : 'text-ink'}`}>
                                                {store.name}
                                            </p>
                                            <p className="text-[11px] text-ink-mute font-medium mt-0.5">
                                                {store.dish_count > 0 ? `${store.dish_count} dishes available` : 'Starter menu'}
                                            </p>
                                        </div>
                                        <span className={`w-6 h-6 rounded-full flex items-center justify-center flex-shrink-0 ${
                                            isSelected
                                                ? 'bg-clay text-white'
                                                : 'bg-sand text-transparent border border-line'
                                        }`}>
                                            <Check size={13} />
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Step 2: Ordering Method */}
                <div className="w-full">
                    <p className="eyebrow mb-3 px-1">Step 2 · Choose how to order</p>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 w-full">
                    <ChoiceCard
                        onClick={() => navigate('/voice')}
                        icon={Mic}
                        tone="clay"
                        title="Order by voice"
                        body="Just say what you want — quantities, spice level, the lot. We'll build your order as you speak and suggest what goes well with it."
                        cta="Start talking"
                    />
                    <ChoiceCard
                        onClick={() => navigate('/visual-menu')}
                        icon={LayoutGrid}
                        tone="saffron"
                        title="Browse the menu"
                        body="See everything we serve, filter by category, and add dishes to your cart with a tap. No rush, no queue."
                        cta="Open the menu"
                    />
                    </div>
                </div>
            </div>
        </div>
    );
}
