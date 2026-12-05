import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || '/api';

const api = axios.create({
    baseURL: API_URL
});

// Attach the JWT on every request
api.interceptors.request.use(config => {
    const token = localStorage.getItem('token');
    if (token) {
        config.headers['x-auth-token'] = token;
    }
    return config;
});

// A 401 means the token expired or was revoked — drop it and bounce to login
api.interceptors.response.use(
    r => r,
    err => {
        if (err.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
            localStorage.removeItem('token');
            localStorage.removeItem('user');
            window.location.href = '/login';
        }
        return Promise.reject(err);
    }
);

export const auth = {
    login: (credentials) => api.post('/auth/login', credentials).then(r => r.data),
    register: (userData) => api.post('/auth/register', userData).then(r => r.data),
};

export const analytics = {
    getRevenue: () => api.get('/analytics/revenue').then(r => r.data),
    getMenu: () => api.get('/analytics/menu').then(r => r.data),
    getTrends: () => api.get('/analytics/trends').then(r => r.data),
    getRestaurants: () => api.get('/analytics/restaurants').then(r => r.data),
};

export const pricing = {
    getAll: () => api.get('/pricing').then(r => r.data),
};

export const combos = {
    getAll: () => api.get('/combos').then(r => r.data),
    getTop: () => api.get('/combos/top').then(r => r.data),
    getStore: () => api.get('/combos/store').then(r => r.data),
};

export const orders = {
    getAll: () => api.get('/orders').then(r => r.data),
    getOne: (id) => api.get(`/orders/${id}`).then(r => r.data),
    getKOT: (id) => api.get(`/orders/${id}/kot`).then(r => r.data),
    create: (data) => api.post('/orders', data).then(r => r.data),
    setStatus: (id, status) => api.patch(`/orders/${id}/status`, { status }).then(r => r.data),
};

export const voice = {
    // POST /api/voice/parse — turns a spoken/typed sentence into cart items
    parse: (transcript, language, restaurant, cart) =>
        api.post('/voice/parse', {
            transcript,
            language,
            ...(restaurant ? { restaurant } : {}),
            ...(cart ? { cart } : {}),
        }).then(r => r.data),
    // POST /api/voice/upsell — combo suggestions for the current cart
    upsell: (cartItems) =>
        api.post('/voice/upsell', { cart_items: cartItems }).then(r => r.data),
    // POST /api/voice/confirm — generates the Kitchen Order Ticket
    confirm: (payload) => api.post('/voice/confirm', payload).then(r => r.data),
    // GET /api/voice/menu — live menu for the kiosk picker
    getMenu: (restaurant) =>
        api.get('/voice/menu', restaurant ? { params: { restaurant } } : undefined).then(r => r.data),
};

export const menu = {
    getAll: (restaurant) =>
        api.get('/menu', restaurant ? { params: { restaurant } } : undefined).then(r => r.data),
    getRestaurants: () => api.get('/menu/restaurants').then(r => r.data),
    create: (data) => api.post('/menu', data).then(r => r.data),
    update: (id, data) => api.put(`/menu/${id}`, data).then(r => r.data),
    delete: (id) => api.delete(`/menu/${id}`).then(r => r.data),
};

export default api;
