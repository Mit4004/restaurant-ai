import React, { useContext } from 'react';
import { BrowserRouter, Routes, Route, useLocation, Navigate, useNavigate } from 'react-router-dom';
import {
    LayoutDashboard, UtensilsCrossed, Layers, TrendingUp,
    Mic, ClipboardList, Settings, ChefHat, LogOut
} from 'lucide-react';

import Dashboard from './pages/Dashboard';
import MenuAnalytics from './pages/MenuAnalytics';
import CombosPage from './pages/CombosPage';
import PricingPage from './pages/PricingPage';
import VoiceCopilot from './pages/VoiceCopilot';
import VisualMenu from './pages/VisualMenu';
import OrderMonitor from './pages/OrderMonitor';
import ManageMenu from './pages/ManageMenu';
import CustomerHome from './pages/CustomerHome';
import Login from './pages/Login';
import Register from './pages/Register';
import { AuthProvider, AuthContext } from './context/AuthContext';
import Dock from './Dock';
import { motion, AnimatePresence } from 'framer-motion';

// ── Nav configs ────────────────────────────────────────────────────────
const ADMIN_NAV = [
    { to: '/',            icon: <LayoutDashboard size={20} />, label: 'Dashboard' },
    { to: '/menu',        icon: <UtensilsCrossed size={20} />, label: 'Analytics' },
    { to: '/combos',      icon: <Layers size={20} />,          label: 'Combos' },
    { to: '/pricing',     icon: <TrendingUp size={20} />,      label: 'Pricing' },
    { to: '/orders',      icon: <ClipboardList size={20} />,   label: 'Orders' },
    { to: '/manage-menu', icon: <Settings size={20} />,        label: 'Setup' },
];

const USER_NAV = [
    { to: '/home',        icon: <LayoutDashboard size={20} />, label: 'Home' },
    { to: '/voice',       icon: <Mic size={20} />,             label: 'Voice AI' },
    { to: '/visual-menu', icon: <ClipboardList size={20} />,   label: 'Digital Menu' },
];

// ── Top Bar with Dock ──────────────────────────────────────────────────
function TopBar() {
    const loc = useLocation();
    const { user, logout } = useContext(AuthContext);
    const navigate = useNavigate();
    const navItems = user?.role === 'admin' ? ADMIN_NAV : USER_NAV;

    const dockItems = navItems.map(n => ({
        icon: n.icon,
        label: n.label,
        active: loc.pathname === n.to,
        onClick: () => navigate(n.to),
    }));

    return (
        <header className="fixed top-0 left-0 right-0 z-40 flex items-center justify-between px-6 gap-4"
            style={{
                height: 72,
                background: 'rgba(251,247,240,0.85)',
                backdropFilter: 'blur(20px)',
                WebkitBackdropFilter: 'blur(20px)',
                borderBottom: '1px solid var(--line)',
            }}>

            {/* Logo */}
            <div className="flex items-center gap-3 flex-shrink-0">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center"
                    style={{ background: 'linear-gradient(135deg, #C0472F, #E08A3C)', boxShadow: '0 4px 12px rgba(192,71,47,0.28)' }}>
                    <ChefHat size={19} className="text-white" />
                </div>
                <div>
                    <p className="text-sm font-extrabold tracking-tight text-ink leading-none">PetPuja AI</p>
                    <p className="text-[9px] text-ink-mute uppercase tracking-[0.18em] font-bold mt-0.5">Revenue Lab</p>
                </div>
            </div>

            {/* ── Dock (centered) ── */}
            <div className="flex-1 flex justify-center">
                <Dock
                    items={dockItems}
                    panelHeight={52}
                    baseItemSize={38}
                    magnification={54}
                />
            </div>

            {/* Right – status + user */}
            <div className="flex items-center gap-3 flex-shrink-0">
                <div className="hidden md:flex items-center gap-1.5 text-[10px] px-2.5 py-1.5 rounded-lg bg-basil-soft border border-basil/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-basil animate-pulse" />
                    <span className="text-basil font-bold uppercase tracking-[0.15em]">Live</span>
                </div>
                {user && (
                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-full flex items-center justify-center bg-clay-soft border border-clay/20">
                            <span className="text-xs font-extrabold text-clay">{user.name?.charAt(0)?.toUpperCase()}</span>
                        </div>
                        <span className="text-xs font-semibold text-ink-soft hidden sm:block max-w-[90px] truncate">{user.name}</span>
                        <button onClick={logout} title="Sign out"
                            className="p-2 rounded-lg text-ink-mute hover:text-chili hover:bg-chili-soft transition-colors">
                            <LogOut size={15} />
                        </button>
                    </div>
                )}
            </div>
        </header>
    );
}

// ── Protected Route ────────────────────────────────────────────────────
const ProtectedRoute = ({ children, allowedRoles }) => {
    const { isAuthenticated, loading, user } = useContext(AuthContext);
    const location = useLocation();
    if (loading) return null;
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    if (allowedRoles && !allowedRoles.includes(user?.role)) {
        const target = user?.role === 'admin' ? '/' : user?.role === 'user' ? '/home' : '/login';
        if (target === location.pathname) return <Navigate to="/login" replace />;
        return <Navigate to={target} replace />;
    }
    return children;
};

// Signed-in users shouldn't sit on the login/register screens
const PublicOnlyRoute = ({ children }) => {
    const { isAuthenticated, loading, user } = useContext(AuthContext);
    if (loading) return null;
    if (isAuthenticated) return <Navigate to={user?.role === 'admin' ? '/' : '/home'} replace />;
    return children;
};

const PageWrapper = ({ children }) => (
    <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -5 }}
        transition={{ duration: 0.35, ease: [0.19, 1, 0.22, 1] }}
        className="h-full"
    >
        {children}
    </motion.div>
);

const AppRoutes = () => {
    const location = useLocation();
    const { isAuthenticated, user } = useContext(AuthContext);
    const fallback = !isAuthenticated ? '/login' : (user?.role === 'admin' ? '/' : '/home');

    return (
        <AnimatePresence>
            <Routes location={location} key={location.pathname}>
                <Route path="/login"    element={<PublicOnlyRoute><PageWrapper><Login /></PageWrapper></PublicOnlyRoute>} />
                <Route path="/register" element={<PublicOnlyRoute><PageWrapper><Register /></PageWrapper></PublicOnlyRoute>} />
                <Route path="/"            element={<ProtectedRoute allowedRoles={['admin']}><PageWrapper><Dashboard /></PageWrapper></ProtectedRoute>} />
                <Route path="/menu"        element={<ProtectedRoute allowedRoles={['admin']}><PageWrapper><MenuAnalytics /></PageWrapper></ProtectedRoute>} />
                <Route path="/combos"      element={<ProtectedRoute allowedRoles={['admin']}><PageWrapper><CombosPage /></PageWrapper></ProtectedRoute>} />
                <Route path="/pricing"     element={<ProtectedRoute allowedRoles={['admin']}><PageWrapper><PricingPage /></PageWrapper></ProtectedRoute>} />
                <Route path="/orders"      element={<ProtectedRoute allowedRoles={['admin']}><PageWrapper><OrderMonitor /></PageWrapper></ProtectedRoute>} />
                <Route path="/manage-menu" element={<ProtectedRoute allowedRoles={['admin']}><PageWrapper><ManageMenu /></PageWrapper></ProtectedRoute>} />
                <Route path="/home"        element={<ProtectedRoute allowedRoles={['user']}><PageWrapper><CustomerHome /></PageWrapper></ProtectedRoute>} />
                <Route path="/voice"       element={<ProtectedRoute allowedRoles={['user']}><PageWrapper><VoiceCopilot /></PageWrapper></ProtectedRoute>} />
                <Route path="/visual-menu" element={<ProtectedRoute allowedRoles={['user']}><PageWrapper><VisualMenu /></PageWrapper></ProtectedRoute>} />
                <Route path="*"            element={<Navigate to={fallback} replace />} />
            </Routes>
        </AnimatePresence>
    );
};

// ── App Layout ─────────────────────────────────────────────────────────
const AppLayout = ({ children }) => {
    const { isAuthenticated } = useContext(AuthContext);

    if (!isAuthenticated) {
        return <main className="min-h-screen bg-canvas">{children}</main>;
    }

    return (
        <div className="flex flex-col h-screen bg-canvas text-ink overflow-hidden">
            <TopBar />
            <main className="flex-1 overflow-auto" style={{ paddingTop: 72 }}>
                {children}
            </main>
        </div>
    );
};

// ── Root ───────────────────────────────────────────────────────────────
export default function App() {
    return (
        <AuthProvider>
            <BrowserRouter>
                <AppLayout>
                    <AppRoutes />
                </AppLayout>
            </BrowserRouter>
        </AuthProvider>
    );
}
