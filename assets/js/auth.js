// Authentication Module - Enhanced

class AuthManager {
    constructor() {
        this.baseURL = '/api/auth';
        this.tokenKey = 'authToken';
        this.refreshTokenKey = 'refreshToken';
        this.userKey = 'currentUser';
        this.autoRefreshInterval = null;
    }

    // Store tokens
    setTokens(accessToken, refreshToken) {
        localStorage.setItem(this.tokenKey, accessToken);
        localStorage.setItem(this.refreshTokenKey, refreshToken);
        this.startAutoRefresh();
    }

    // Get access token
    getToken() {
        return localStorage.getItem(this.tokenKey);
    }

    // Set current user
    setCurrentUser(user) {
        localStorage.setItem(this.userKey, JSON.stringify(user));
    }

    // Get current user
    getCurrentUser() {
        const user = localStorage.getItem(this.userKey);
        return user ? JSON.parse(user) : null;
    }

    // Check if user is logged in
    isLoggedIn() {
        return !!this.getToken();
    }

    // Register user
    async register(userData) {
        try {
            const response = await fetch(`${this.baseURL}/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(userData)
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Registration failed');
            }

            const data = await response.json();
            this.setTokens(data.accessToken, data.refreshToken);
            this.setCurrentUser(data.user);
            
            return data;
        } catch (error) {
            console.error('Registration error:', error);
            throw error;
        }
    }

    // Login user
    async login(email, password) {
        try {
            const response = await fetch(`${this.baseURL}/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Login failed');
            }

            const data = await response.json();
            this.setTokens(data.accessToken, data.refreshToken);
            this.setCurrentUser(data.user);
            
            return data;
        } catch (error) {
            console.error('Login error:', error);
            throw error;
        }
    }

    // Logout
    async logout() {
        try {
            const token = this.getToken();
            if (token) {
                await fetch(`${this.baseURL}/logout`, {
                    method: 'POST',
                    headers: { 
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                });
            }
        } catch (error) {
            console.error('Logout error:', error);
        }

        this.clearAuth();
    }

    // Clear auth data
    clearAuth() {
        localStorage.removeItem(this.tokenKey);
        localStorage.removeItem(this.refreshTokenKey);
        localStorage.removeItem(this.userKey);
        this.stopAutoRefresh();
    }

    // Refresh token
    async refreshToken() {
        try {
            const refreshToken = localStorage.getItem(this.refreshTokenKey);
            if (!refreshToken) {
                throw new Error('No refresh token');
            }

            const response = await fetch(`${this.baseURL}/refresh`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ refreshToken })
            });

            if (!response.ok) {
                this.clearAuth();
                throw new Error('Token refresh failed');
            }

            const data = await response.json();
            this.setTokens(data.accessToken, data.refreshToken);
            
            return data;
        } catch (error) {
            console.error('Token refresh error:', error);
            this.clearAuth();
            throw error;
        }
    }

    // Auto-refresh token before expiry
    startAutoRefresh() {
        // Refresh every 20 minutes (before 24h expiry)
        this.autoRefreshInterval = setInterval(() => {
            this.refreshToken().catch(() => {
                window.location.href = '/pages/login.html';
            });
        }, 20 * 60 * 1000);
    }

    // Stop auto-refresh
    stopAutoRefresh() {
        if (this.autoRefreshInterval) {
            clearInterval(this.autoRefreshInterval);
        }
    }

    // Request password reset
    async requestPasswordReset(email) {
        try {
            const response = await fetch(`${this.baseURL}/forgot-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Request failed');
            }

            return response.json();
        } catch (error) {
            console.error('Password reset request error:', error);
            throw error;
        }
    }

    // Reset password with token
    async resetPassword(token, password) {
        try {
            const response = await fetch(`${this.baseURL}/reset-password`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token, password })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Reset failed');
            }

            return response.json();
        } catch (error) {
            console.error('Password reset error:', error);
            throw error;
        }
    }

    // Verify email
    async verifyEmail(token) {
        try {
            const response = await fetch(`${this.baseURL}/verify-email`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token })
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || 'Verification failed');
            }

            return response.json();
        } catch (error) {
            console.error('Email verification error:', error);
            throw error;
        }
    }

    // Get current user profile
    async getProfile() {
        try {
            const token = this.getToken();
            if (!token) {
                throw new Error('Not authenticated');
            }

            const response = await fetch(`${this.baseURL}/me`, {
                method: 'GET',
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (!response.ok) {
                if (response.status === 401) {
                    this.clearAuth();
                }
                throw new Error('Failed to fetch profile');
            }

            return response.json();
        } catch (error) {
            console.error('Profile fetch error:', error);
            throw error;
        }
    }
}

// Initialize auth manager globally
window.auth = new AuthManager();

// Check if user is logged in and redirect
function requireAuth(redirectPath = '/pages/login.html') {
    if (!window.auth.isLoggedIn()) {
        window.location.href = redirectPath;
    }
}

// Initialize auth on page load
document.addEventListener('DOMContentLoaded', () => {
    // Auto-refresh token if logged in
    if (window.auth.isLoggedIn()) {
        window.auth.startAutoRefresh();
    }

    // Setup form handlers
    setupFormHandlers();
});

// Setup form handlers for auth pages
function setupFormHandlers() {
    // Login form
    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const email = document.getElementById('email').value;
            const password = document.getElementById('password').value;
            const rememberMe = document.getElementById('remember').checked;

            try {
                const result = await window.auth.login(email, password);
                
                if (rememberMe) {
                    localStorage.setItem('rememberEmail', email);
                }

                showNotification('Success!', 'Login successful', 'success');
                setTimeout(() => {
                    window.location.href = '/pages/dashboard.html';
                }, 1500);
            } catch (error) {
                showNotification('Error', error.message, 'error');
            }
        });
    }

    // Register form
    const registerForm = document.getElementById('registerForm');
    if (registerForm) {
        registerForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const formData = new FormData(registerForm);
            const data = {
                email: formData.get('email'),
                password: formData.get('password'),
                fullname: formData.get('fullname'),
                phone: formData.get('phone'),
                role: formData.get('role')
            };

            // Validate password match
            if (data.password !== formData.get('confirmPassword')) {
                showNotification('Error', 'Passwords do not match', 'error');
                return;
            }

            try {
                const result = await window.auth.register(data);
                showNotification('Success!', 'Registration successful', 'success');
                setTimeout(() => {
                    window.location.href = '/pages/dashboard.html';
                }, 1500);
            } catch (error) {
                showNotification('Error', error.message, 'error');
            }
        });
    }

    // Forgot password form
    const forgotForm = document.getElementById('forgotPasswordForm');
    if (forgotForm) {
        forgotForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const email = document.getElementById('email').value;

            try {
                await window.auth.requestPasswordReset(email);
                showNotification('Success!', 'Reset link sent to your email', 'success');
                setTimeout(() => {
                    document.getElementById('email').value = '';
                }, 1500);
            } catch (error) {
                showNotification('Error', error.message, 'error');
            }
        });
    }

    // Reset password form
    const resetForm = document.getElementById('resetPasswordForm');
    if (resetForm) {
        resetForm.addEventListener('submit', async (e) => {
            e.preventDefault();

            const password = document.getElementById('password').value;
            const confirmPassword = document.getElementById('confirmPassword').value;

            if (password !== confirmPassword) {
                showNotification('Error', 'Passwords do not match', 'error');
                return;
            }

            // Get token from URL
            const params = new URLSearchParams(window.location.search);
            const token = params.get('token');

            if (!token) {
                showNotification('Error', 'Invalid reset link', 'error');
                return;
            }

            try {
                await window.auth.resetPassword(token, password);
                showNotification('Success!', 'Password reset successful', 'success');
                setTimeout(() => {
                    window.location.href = '/pages/login.html';
                }, 1500);
            } catch (error) {
                showNotification('Error', error.message, 'error');
            }
        });
    }
}

// Password strength indicator
function checkPasswordStrength(password) {
    let strength = 0;
    if (password.length >= 8) strength++;
    if (/[a-z]/.test(password)) strength++;
    if (/[A-Z]/.test(password)) strength++;
    if (/[0-9]/.test(password)) strength++;
    if (/[^a-zA-Z0-9]/.test(password)) strength++;

    const strengthMeter = document.querySelector('.strength-meter');
    const strengthText = document.querySelector('.strength-text');

    if (strengthMeter && strengthText) {
        const levels = ['Weak', 'Fair', 'Good', 'Strong', 'Very Strong'];
        const colors = ['#ff4444', '#ffaa00', '#ffdd00', '#88dd00', '#00cc44'];
        
        strengthMeter.style.width = (strength * 20) + '%';
        strengthMeter.style.backgroundColor = colors[strength - 1];
        strengthText.textContent = `Password strength: ${levels[strength - 1]}`;
    }
}

// Auto pre-fill email from remember
document.addEventListener('DOMContentLoaded', () => {
    const emailInput = document.getElementById('email');
    if (emailInput && localStorage.getItem('rememberEmail')) {
        emailInput.value = localStorage.getItem('rememberEmail');
    }

    // Password strength check
    const passwordInput = document.getElementById('password');
    if (passwordInput) {
        passwordInput.addEventListener('input', (e) => {
            checkPasswordStrength(e.target.value);
        });
    }
});
