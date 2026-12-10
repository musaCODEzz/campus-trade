import axios from 'axios';

// 1. The Central Base URL for our Django REST API (uses VITE_API_URL in production)
const API_BASE_URL = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/$/, '');

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// 2. Request Interceptor: Automatically attaches the JWT token to every request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('access_token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    if (config.data instanceof FormData) {
      delete config.headers['Content-Type'];
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// 3. Response Interceptor: If access token expired (401), try to refresh it
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = localStorage.getItem('refresh_token');

      if (refreshToken) {
        try {
          // Ask Django for a new access token using our refresh token
          const res = await axios.post(`${API_BASE_URL}/auth/token/refresh/`, {
            refresh: refreshToken,
          });
          const newAccess = res.data.access;
          localStorage.setItem('access_token', newAccess);

          // Retry the original request that failed
          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          return api(originalRequest);
        } catch {
          // If refresh token also expired, log out completely
          localStorage.removeItem('access_token');
          localStorage.removeItem('refresh_token');
          localStorage.removeItem('user');
          window.location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

// ─── Authentication Service ───
export const authService = {
  // Login: receives tokens, saves them, and fetches user profile
  login: async (username, password) => {
    const res = await api.post('/auth/login/', { username, password });
    localStorage.setItem('access_token', res.data.access);
    localStorage.setItem('refresh_token', res.data.refresh);

    // Get current logged-in user profile
    const userRes = await api.get('/auth/user/');
    localStorage.setItem('user', JSON.stringify(userRes.data));
    return userRes.data;
  },

  // Fetch fresh user profile + live listing quota from server
  refreshUser: async () => {
    if (!localStorage.getItem('access_token')) return null;
    const res = await api.get('/auth/user/');
    localStorage.setItem('user', JSON.stringify(res.data));
    return res.data;
  },

  // Request a 6-digit password reset code (student accounts only)
  requestPasswordReset: async (email) => {
    const res = await api.post('/auth/password-reset/request/', { email });
    return res.data;
  },

  // Confirm 6-digit reset code & set new password
  confirmPasswordReset: async (email, code, newPassword) => {
    const res = await api.post('/auth/password-reset/confirm/', {
      email,
      code,
      new_password: newPassword,
    });
    return res.data;
  },

  // Register a new student account
  register: async (username, email, password) => {
    const res = await api.post('/auth/register/', { username, email, password });
    return res.data;
  },

  // Read current user from localStorage
  getCurrentUser: () => {
    const userStr = localStorage.getItem('user');
    return userStr ? JSON.parse(userStr) : null;
  },

  // Logout: wipes tokens
  logout: () => {
    localStorage.removeItem('access_token');
    localStorage.removeItem('refresh_token');
    localStorage.removeItem('user');
  },

  isAuthenticated: () => {
    return !!localStorage.getItem('access_token');
  },
};

// ─── Products Service ───
export const productService = {
  // GET /api/products/ (supports ?search=, ?category=, ?ordering=, ?page=)
  getProducts: async (params = {}) => {
    const res = await api.get('/products/', { params });
    return res.data;
  },

  // GET /api/products/mine/
  getMyProducts: async (status = '') => {
    const params = status ? { status } : {};
    const res = await api.get('/products/mine/', { params });
    return res.data;
  },

  // GET /api/products/:id/
  getProduct: async (id) => {
    const res = await api.get(`/products/${id}/`);
    return res.data;
  },

  // POST /api/products/
  createProduct: async (productData) => {
    const res = await api.post('/products/', productData);
    return res.data;
  },

  // PATCH /api/products/:id/
  updateProduct: async (id, productData) => {
    const res = await api.patch(`/products/${id}/`, productData);
    return res.data;
  },

  // DELETE /api/products/:id/
  deleteProduct: async (id) => {
    const res = await api.delete(`/products/${id}/`);
    return res.data;
  },
};

// ─── Contact Service ───
export const contactService = {
  // POST /api/contact/
  sendMessage: async (data) => {
    const res = await api.post('/contact/', data);
    return res.data;
  },
};

// ─── M-Pesa Service ───
export const mpesaService = {
  // GET /api/mpesa/status/:checkoutRequestId/
  checkStatus: async (checkoutRequestId) => {
    const res = await api.get(`/mpesa/status/${checkoutRequestId}/`);
    return res.data;
  },

  // POST /api/mpesa/semester-pass/
  buySemesterPass: async (phoneNumber) => {
    const res = await api.post('/mpesa/semester-pass/', {
      phone_number: phoneNumber,
    });
    return res.data;
  },
};

// ─── Cart Service ───
export const cartService = {
  // GET /api/cart/
  getCart: async () => {
    const res = await api.get('/cart/');
    return res.data;
  },

  // POST /api/cart/
  addItem: async (productId) => {
    const res = await api.post('/cart/', { product_id: productId });
    return res.data;
  },

  // DELETE /api/cart/:productId/
  removeItem: async (productId) => {
    const res = await api.delete(`/cart/${productId}/`);
    return res.data;
  },

  // DELETE /api/cart/
  clearCart: async () => {
    const res = await api.delete('/cart/');
    return res.data;
  },
};

// ─── CampusBot AI Assistant Service ───
export const chatService = {
  // POST /api/chat/
  sendMessage: async (message, pendingProductId = null, history = []) => {
    const res = await api.post('/chat/', {
      message,
      pending_product_id: pendingProductId,
      history,
    });
    return res.data;
  },
};

// ─── Admin Service (Staff Only) ───
export const adminService = {
  // GET /api/admin/dashboard/
  getDashboard: async () => {
    const res = await api.get('/admin/dashboard/');
    return res.data;
  },

  // PATCH /api/admin/users/:id/toggle-active/
  toggleUserActive: async (userId) => {
    const res = await api.patch(`/admin/users/${userId}/toggle-active/`);
    return res.data;
  },

  // DELETE /api/admin/messages/:id/
  deleteMessage: async (messageId) => {
    const res = await api.delete(`/admin/messages/${messageId}/`);
    return res.data;
  },

  // PATCH /api/admin/transactions/:id/settle/
  settleTransaction: async (transactionId) => {
    const res = await api.patch(`/admin/transactions/${transactionId}/settle/`);
    return res.data;
  },
};

export default api;
