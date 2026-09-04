import React, { useState, useContext } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { ChefHat, Lock, Mail } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { auth as authApi } from '../api';

export default function Login() {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const { login } = useContext(AuthContext);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setIsLoading(true);
        setError('');
        try {
            const res = await authApi.login({ email, password });
            if (res.token) {
                login(res.user, res.token);
                navigate(res.user.role === 'admin' ? '/' : '/home', { replace: true });
            } else {
                setError(res.error || 'Login failed');
            }
        } catch (err) {
            setError(err.response?.data?.error || 'Invalid credentials');
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-canvas p-4 relative overflow-hidden">
            {/* Warm ambient wash */}
            <div className="absolute top-[-25%] left-[-15%] w-[55%] h-[55%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(224,138,60,0.18)' }} />
            <div className="absolute bottom-[-25%] right-[-15%] w-[55%] h-[55%] rounded-full blur-[130px] pointer-events-none"
                style={{ background: 'rgba(192,71,47,0.12)' }} />

            <div className="card p-8 w-full max-w-md relative z-10" style={{ boxShadow: 'var(--shadow-lift)' }}>
                <div className="text-center mb-8">
                    <div className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center mb-4"
                        style={{ background: 'linear-gradient(135deg,#C0472F,#E08A3C)', boxShadow: '0 8px 20px rgba(192,71,47,0.28)' }}>
                        <ChefHat size={32} className="text-white" />
                    </div>
                    <h2 className="text-3xl font-extrabold text-ink mb-2 tracking-tight">Welcome back</h2>
                    <p className="text-ink-soft text-sm">Sign in to your PetPuja AI workspace</p>
                </div>

                {error && (
                    <div className="mb-6 p-3.5 rounded-xl text-sm bg-chili-soft text-chili border border-chili/20 text-center font-medium">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5">
                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-ink block">Email</label>
                        <div className="relative">
                            <Mail size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                                className="field pl-11"
                                placeholder="name@restaurant.com"
                            />
                        </div>
                    </div>

                    <div className="space-y-1.5">
                        <label className="text-sm font-semibold text-ink block">Password</label>
                        <div className="relative">
                            <Lock size={17} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink-mute" />
                            <input
                                type="password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                                className="field pl-11"
                                placeholder="••••••••"
                            />
                        </div>
                    </div>

                    <button type="submit" disabled={isLoading} className="btn btn-primary w-full py-3.5 mt-2">
                        {isLoading ? 'Signing in…' : 'Sign In'}
                    </button>
                </form>

                <p className="mt-8 text-center text-sm text-ink-soft">
                    Don't have an account?{' '}
                    <Link to="/register" className="text-clay font-semibold hover:text-clay-dark transition-colors">Create one</Link>
                </p>
            </div>
        </div>
    );
}
