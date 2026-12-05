import React, { createContext, useState, useEffect } from 'react';

export const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
    const [user, setUser] = useState(null);
    const [token, setToken] = useState(null);
    const [loading, setLoading] = useState(true);
    const [selectedRestaurant, setSelectedRestaurantState] = useState(() => {
        return localStorage.getItem('selectedRestaurant') || 'Standard Restaurant';
    });

    const setSelectedRestaurant = (restaurantName) => {
        const value = (restaurantName || '').trim() || 'Standard Restaurant';
        setSelectedRestaurantState(value);
        localStorage.setItem('selectedRestaurant', value);
    };

    useEffect(() => {
        // Load user from local storage safely; clear corrupt/incomplete sessions
        const storedToken = localStorage.getItem('token');
        const storedUser = localStorage.getItem('user');
        if (storedToken && storedUser) {
            try {
                const parsed = JSON.parse(storedUser);
                if (parsed && typeof parsed === 'object' && (parsed.role === 'admin' || parsed.role === 'user')) {
                    setToken(storedToken);
                    setUser(parsed);
                } else {
                    localStorage.removeItem('token');
                    localStorage.removeItem('user');
                }
            } catch {
                localStorage.removeItem('token');
                localStorage.removeItem('user');
            }
        }
        setLoading(false);
    }, []);

    const login = (userData, authToken) => {
        setUser(userData);
        setToken(authToken);
        localStorage.setItem('token', authToken);
        localStorage.setItem('user', JSON.stringify(userData));
    };

    const logout = () => {
        setUser(null);
        setToken(null);
        localStorage.removeItem('token');
        localStorage.removeItem('user');
    };

    return (
        <AuthContext.Provider value={{
            user,
            token,
            login,
            logout,
            isAuthenticated: !!user,
            loading,
            selectedRestaurant,
            setSelectedRestaurant,
        }}>
            {children}
        </AuthContext.Provider>
    );
};
