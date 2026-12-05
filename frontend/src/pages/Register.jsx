import React, { useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ChefHat, Lock, Mail, User, Store, ChevronDown, Key } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { auth as authApi } from '../api';

export default function Register() {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [role, setRole] = useState('user');
    const [restaurantName, setRestaurantName] = useState("Domino's Pizza");
    const [inviteCode, setInviteCode] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');
        const trimmedRestaurant = restaurantName.trim();
        if (role === 'admin' && !trimmedRestaurant) {
            setError('Please enter your restaurant name.');
            return;
        }
        setIsLoading(true);
        try {
            const payload = {
                name: name.trim(),
                email: email.trim(),
                password,
                role,
                restaurantName: role === 'admin' ? trimmedRestaurant : 'Standard Restaurant',
            };
            if (role === 'admin' && inviteCode.trim()) {
                payload.inviteCode = inviteCode.trim();
            }
            const res = await authApi.register(payload);
            if (res.token) {
                login(res.user, res.token);
                navigate(res.user.role === 'admin' ? '/' : '/home', { replace: true });
            } else {
                setError(res.error || 'Registration failed');
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Registration failed. That email may already be in use.');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-canvas p-4 relative overflow-hidden">
            <div className="absolute top-[-25%] left-[-15%] w-[55%] h-[55%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(224,138,60,0.18)' }} />
            <div className="absolute bottom-[-25%] right-[-15%] w-[55%] h-[55%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(192,71,47,0.12)' }} />

            <div className="card p-8 w-full max-w-md relative z-10 my-8" style={{ boxShadow: 'var(--shadow-lift)' }}>
                <div className="text-center mb-8">
                    <div className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center mb-4"
                        style={{ background: 'linear-gradient(135deg,#C0472F,#E08A3C)', boxShadow: '0 8px 20px rgba(192,71,47,0.28)' }}>
                        <ChefHat size={32} className="text-white" />
                    </div>
                    <h2 className="text-3xl font-extrabold text-ink mb-2 tracking-tight">Create account</h2>
                    <p className="text-ink-soft text-sm">Get started with PetPuja AI</p>
                </div>

                {error && (
                    <div className="mb-6 p-3.5 rounded-xl text-sm bg-chili-soft text-chili border border-chili/20 text-center font-medium">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-ink block">Full name</label>
                        <div className="relative">
                            <User size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
                            <input type="text" value={name} onChange={(e) => setName(e.target.value)} required
                                className="field pl-11" placeholder="Jane Doe" />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-ink block">Email</label>
                        <div className="relative">
                            <Mail size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
                            <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
                                className="field pl-11" placeholder="name@restaurant.com" />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-ink block">Password</label>
                        <div className="relative">
                            <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
                            <input type="password" value={password} onChange={(e) => setPassword(e.target.value)}
                                required minLength={6} className="field pl-11" placeholder="At least 6 characters" />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-ink block">Account type</label>
                        <div className="relative">
                            <select value={role} onChange={(e) => setRole(e.target.value)} className="field pr-10">
                                <option value="user">Customer — ordering only</option>
                                <option value="admin">Owner — full analytics dashboard</option>
                            </select>
                            <ChevronDown size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-mute pointer-events-none" />
                        </div>
                    </div>

                    {role === 'admin' && (
                        <>
                            <div className="space-y-1.5 animate-in">
                                <label className="text-sm font-semibold text-ink block">Restaurant name</label>
                                <div className="relative">
                                    <Store size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
                                    <input type="text" value={restaurantName} onChange={(e) => setRestaurantName(e.target.value)}
                                        required className="field pl-11" placeholder="e.g. Domino's Pizza" />
                                </div>
                                <p className="text-[11px] text-ink-mute">
                                    This links your dashboard to a restaurant in the market registry.
                                </p>
                            </div>

                            <div className="space-y-1.5 animate-in">
                                <label className="text-sm font-semibold text-ink block">
                                    Invite code <span className="text-xs font-normal text-ink-mute">(optional)</span>
                                </label>
                                <div className="relative">
                                    <Key size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
                                    <input type="text" value={inviteCode} onChange={(e) => setInviteCode(e.target.value)}
                                        className="field pl-11" placeholder="Required if admin invite code is enabled" />
                                </div>
                            </div>
                        </>
                    )}

                    <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-3.5 mt-2">
                        {isLoading ? 'Creating account…' : 'Create Account'}
                    </button>
                </form>

                <p className="mt-8 text-center text-sm text-ink-soft">
                    Already have an account?{' '}
                    <Link to="/login" className="text-clay font-semibold hover:text-clay-dark transition-colors">Sign in</Link>
                </p>
            </div>
        </div>
    );
}
