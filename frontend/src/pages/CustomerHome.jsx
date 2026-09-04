import React, { useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, LayoutGrid, ChefHat, Sparkles, ArrowRight } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';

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
    const { user } = useContext(AuthContext);

    return (
        <div className="min-h-full flex flex-col items-center justify-center px-6 py-12 relative overflow-hidden">
            {/* Warm ambient wash */}
            <div className="absolute top-[-15%] left-[-10%] w-[45%] h-[45%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(224,138,60,0.20)' }} />
            <div className="absolute bottom-[-15%] right-[-10%] w-[45%] h-[45%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(192,71,47,0.14)' }} />

            <div className="relative z-10 w-full max-w-4xl flex flex-col items-center">
                {/* Hero */}
                <div className="text-center mb-12">
                    <div className="inline-flex items-center justify-center w-20 h-20 rounded-3xl mb-6"
                        style={{ background: 'linear-gradient(135deg,#C0472F,#E08A3C)', boxShadow: '0 12px 32px rgba(192,71,47,0.3)' }}>
                        <ChefHat size={40} className="text-white" />
                    </div>
                    <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight text-ink">
                        {user?.name ? `Hello, ${user.name.split(' ')[0]}` : 'Welcome'}
                    </h1>
                    <p className="text-lg text-ink-soft mt-3 max-w-xl mx-auto">
                        Order however you like — talk to our assistant, or browse the menu at your own pace.
                    </p>
                    <p className="inline-flex items-center gap-1.5 text-xs font-bold text-saffron-dark bg-saffron-soft border border-saffron/30 rounded-full px-3 py-1.5 mt-5">
                        <Sparkles size={12} /> Understands English, Hindi &amp; Gujarati
                    </p>
                </div>

                {/* Choices */}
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
    );
}
