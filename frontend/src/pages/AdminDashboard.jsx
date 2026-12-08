import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { adminService, authService, productService } from '../services/api';
import { getCategoryLabel } from '../constants/productOptions';

const STATUS_BADGE = {
  PAID: { bg: '#dcfce7', color: '#166534' },
  PENDING: { bg: '#fef3c7', color: '#92400e' },
  FAILED: { bg: '#fee2e2', color: '#991b1b' },
};

export default function AdminDashboard() {
  const navigate = useNavigate();
  const currentUser = authService.getCurrentUser();
  const isAdmin = Boolean(currentUser?.is_staff);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('listings');
  const [confirmProductId, setConfirmProductId] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

  useEffect(() => {
    if (!isAdmin) {
      navigate('/');
      return;
    }

    let ignore = false;
    adminService
      .getDashboard()
      .then((res) => {
        if (!ignore) {
          setData(res);
          setError(null);
        }
      })
      .catch(() => {
        if (!ignore) {
          setError('Could not load Admin Dashboard. Make sure you are logged in with a staff account.');
        }
      })
      .finally(() => {
        if (!ignore) {
          setLoading(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [isAdmin, navigate]);

  const loadDashboard = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminService.getDashboard();
      setData(res);
    } catch {
      setError('Could not load Admin Dashboard. Make sure you are logged in with a staff account.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProduct = async (productId) => {
    setBusyKey(`product-${productId}`);
    try {
      await productService.deleteProduct(productId);
      setData((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
        stats: {
          ...prev.stats,
          active_products: prev.products.filter((p) => p.id !== productId && !p.is_sold).length,
          sold_products: prev.products.filter((p) => p.id !== productId && p.is_sold).length,
        },
      }));
      setConfirmProductId(null);
    } catch {
      setError('Failed to delete listing.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleUser = async (userId) => {
    setBusyKey(`user-${userId}`);
    try {
      const updated = await adminService.toggleUserActive(userId);
      setData((prev) => ({
        ...prev,
        users: prev.users.map((u) => (u.id === userId ? { ...u, is_active: updated.is_active } : u)),
      }));
    } catch (err) {
      setError(err.response?.data?.error || 'Could not update user status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDeleteMessage = async (msgId) => {
    setBusyKey(`msg-${msgId}`);
    try {
      await adminService.deleteMessage(msgId);
      setData((prev) => ({
        ...prev,
        messages: prev.messages.filter((m) => m.id !== msgId),
        stats: {
          ...prev.stats,
          total_messages: prev.stats.total_messages - 1,
        },
      }));
    } catch {
      setError('Could not delete contact message.');
    } finally {
      setBusyKey(null);
    }
  };

  const formatDate = (dateStr) =>
    dateStr
      ? new Date(dateStr).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : '—';

  if (!isAdmin) return null;

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border my-5" style={{ color: 'var(--accent-lime)' }} role="status"></div>
        <p className="text-secondary">Loading Admin Dashboard...</p>
      </div>
    );
  }

  const stats = data?.stats || {};
  const products = data?.products || [];
  const users = data?.users || [];
  const messages = data?.messages || [];
  const transactions = data?.transactions || [];

  const tabs = [
    { id: 'listings', label: `Listings (${products.length})`, icon: 'bi-bag' },
    { id: 'users', label: `Students (${users.length})`, icon: 'bi-people' },
    { id: 'messages', label: `Messages (${messages.length})`, icon: 'bi-envelope' },
    { id: 'payments', label: `M-Pesa Payments (${transactions.length})`, icon: 'bi-phone' },
  ];

  const statCards = [
    {
      label: 'Registered Students',
      value: stats.total_users ?? 0,
      icon: 'bi-people',
      sub: 'Total accounts',
    },
    {
      label: 'Active Listings',
      value: stats.active_products ?? 0,
      icon: 'bi-bag-check',
      sub: `${stats.sold_products ?? 0} marked sold`,
    },
    {
      label: 'M-Pesa Confirmed',
      value: `Ksh ${stats.paid_revenue ?? '0.00'}`,
      icon: 'bi-cash-coin',
      sub: `${stats.total_transactions ?? 0} prompt(s) sent`,
    },
    {
      label: 'Contact Inbox',
      value: stats.total_messages ?? 0,
      icon: 'bi-chat-left-text',
      sub: 'Messages from students',
    },
  ];

  return (
    <div className="container py-5">
      {/* Page Header */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '2.2rem', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.8px' }}>
            Admin Dashboard<span style={{ color: 'var(--accent-lime)' }}>.</span>
          </h1>
          <p className="mb-0" style={{ color: 'var(--text-secondary)', fontSize: '0.95rem' }}>
            Manage marketplace listings, student accounts, messages, and M-Pesa transactions.
          </p>
        </div>

        <button type="button" onClick={loadDashboard} className="btn-outline-custom align-self-start">
          <i className="bi bi-arrow-clockwise me-1"></i> Refresh
        </button>
      </div>

      {error && (
        <div className="alert alert-danger d-flex align-items-center gap-2 mb-4">
          <i className="bi bi-exclamation-triangle-fill"></i>
          <span>{error}</span>
        </div>
      )}

      {/* KPI Summary Cards */}
      <div className="row g-3 mb-4">
        {statCards.map((card) => (
          <div key={card.label} className="col-6 col-lg-3">
            <div className="admin-stat-card">
              <div className="d-flex justify-content-between align-items-start mb-2">
                <span className="small fw-semibold text-uppercase" style={{ color: 'var(--text-secondary)', fontSize: '0.74rem', letterSpacing: '0.7px' }}>
                  {card.label}
                </span>
                <i className={`bi ${card.icon}`} style={{ color: 'var(--accent-lime)', fontSize: '1.2rem' }}></i>
              </div>
              <div className="fw-bolder mb-1" style={{ fontSize: '1.65rem', color: 'var(--text-primary)' }}>
                {card.value}
              </div>
              <div className="small" style={{ color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                {card.sub}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Main Tabbed Panel */}
      <div
        className="p-4 rounded-3"
        style={{ background: 'var(--card-bg)', border: '1px solid var(--border-color)' }}
      >
        <div className="admin-tablist" role="tablist" aria-label="Admin sections">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              id={`tab-${tab.id}`}
              role="tab"
              aria-selected={activeTab === tab.id}
              className="admin-tab-btn"
              onClick={() => setActiveTab(tab.id)}
            >
              <i className={`bi ${tab.icon}`}></i>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Tab 1: Listings */}
        {activeTab === 'listings' && (
          <div role="tabpanel" aria-labelledby="tab-listings" tabIndex={0}>
            {products.length === 0 ? (
              <p className="text-secondary text-center py-4 mb-0">No marketplace listings found.</p>
            ) : (
              <div className="table-responsive" tabIndex={0} role="region" aria-label="Marketplace listings table">
                <table className="table align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Item</th>
                      <th scope="col">Category</th>
                      <th scope="col">Price</th>
                      <th scope="col">Seller</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {products.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <div className="d-flex align-items-center gap-2">
                            {item.images?.[0]?.image ? (
                              <img
                                src={item.images[0].image}
                                alt={item.title}
                                style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '6px' }}
                              />
                            ) : (
                              <div
                                className="d-flex align-items-center justify-content-center"
                                style={{ width: '40px', height: '40px', borderRadius: '6px', background: '#f1f5f9', color: '#94a3b8' }}
                              >
                                <i className="bi bi-image"></i>
                              </div>
                            )}
                            <Link to={`/products/${item.id}`} className="fw-semibold" style={{ color: 'var(--text-primary)' }}>
                              {item.title}
                            </Link>
                          </div>
                        </td>
                        <td className="small text-secondary">{getCategoryLabel(item.category)}</td>
                        <td className="fw-semibold" style={{ color: 'var(--accent-lime)' }}>Ksh {item.price}</td>
                        <td className="small">@{item.seller}</td>
                        <td>
                          <span
                            className="badge"
                            style={{
                              backgroundColor: item.is_sold ? '#e2e8f0' : '#dcfce7',
                              color: item.is_sold ? '#334155' : '#166534',
                            }}
                          >
                            {item.is_sold ? 'Sold' : 'Active'}
                          </span>
                        </td>
                        <td className="text-end">
                          {confirmProductId === item.id ? (
                            <div className="d-inline-flex gap-1">
                              <button
                                type="button"
                                disabled={busyKey === `product-${item.id}`}
                                onClick={() => handleDeleteProduct(item.id)}
                                className="btn btn-danger btn-sm"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmProductId(null)}
                                className="btn btn-outline-secondary btn-sm"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmProductId(item.id)}
                              className="btn btn-outline-danger btn-sm"
                              aria-label={`Delete ${item.title}`}
                            >
                              <i className="bi bi-trash"></i>
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Users */}
        {activeTab === 'users' && (
          <div role="tabpanel" aria-labelledby="tab-users" tabIndex={0}>
            <div className="table-responsive" tabIndex={0} role="region" aria-label="Registered students table">
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th scope="col">Username</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Listings</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-end">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td className="fw-semibold">@{u.username}</td>
                      <td className="small text-secondary">{u.email || '—'}</td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            backgroundColor: u.is_staff ? '#dcfce7' : '#f1f5f9',
                            color: u.is_staff ? '#166534' : '#334155',
                          }}
                        >
                          {u.is_staff ? 'Admin' : 'Student'}
                        </span>
                      </td>
                      <td>{u.listing_count}</td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            backgroundColor: u.is_active ? '#dcfce7' : '#fee2e2',
                            color: u.is_active ? '#166534' : '#991b1b',
                          }}
                        >
                          {u.is_active ? 'Active' : 'Suspended'}
                        </span>
                      </td>
                      <td className="text-end">
                        <button
                          type="button"
                          disabled={u.id === currentUser.id || busyKey === `user-${u.id}`}
                          onClick={() => handleToggleUser(u.id)}
                          className={`btn btn-sm ${u.is_active ? 'btn-outline-danger' : 'btn-outline-success'}`}
                        >
                          {u.id === currentUser.id ? 'Current Admin' : u.is_active ? 'Suspend' : 'Activate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Tab 3: Contact Messages */}
        {activeTab === 'messages' && (
          <div role="tabpanel" aria-labelledby="tab-messages" tabIndex={0}>
            {messages.length === 0 ? (
              <p className="text-secondary text-center py-4 mb-0">No contact messages yet.</p>
            ) : (
              <div className="table-responsive" tabIndex={0} role="region" aria-label="Contact messages table">
                <table className="table align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">From</th>
                      <th scope="col">Email</th>
                      <th scope="col">Message</th>
                      <th scope="col">Date</th>
                      <th scope="col" className="text-end">Delete</th>
                    </tr>
                  </thead>
                  <tbody>
                    {messages.map((m) => (
                      <tr key={m.id}>
                        <td className="fw-semibold">{m.name}</td>
                        <td className="small">
                          <a href={`mailto:${m.email}`} style={{ color: 'var(--accent-lime)' }}>
                            {m.email}
                          </a>
                        </td>
                        <td className="small" style={{ maxWidth: '380px' }}>{m.message}</td>
                        <td className="small text-secondary text-nowrap">{formatDate(m.created_at)}</td>
                        <td className="text-end">
                          <button
                            type="button"
                            disabled={busyKey === `msg-${m.id}`}
                            onClick={() => handleDeleteMessage(m.id)}
                            className="btn btn-outline-danger btn-sm"
                            aria-label={`Delete message from ${m.name}`}
                          >
                            <i className="bi bi-trash"></i>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Tab 4: M-Pesa Transactions */}
        {activeTab === 'payments' && (
          <div role="tabpanel" aria-labelledby="tab-payments" tabIndex={0}>
            {transactions.length === 0 ? (
              <p className="text-secondary text-center py-4 mb-0">No M-Pesa payment requests recorded yet.</p>
            ) : (
              <div className="table-responsive" tabIndex={0} role="region" aria-label="M-Pesa transactions table">
                <table className="table align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Product</th>
                      <th scope="col">Seller</th>
                      <th scope="col">Buyer Phone</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Status</th>
                      <th scope="col">Receipt</th>
                      <th scope="col">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {transactions.map((t) => {
                      const badge = STATUS_BADGE[t.status] || STATUS_BADGE.PENDING;
                      return (
                        <tr key={t.id}>
                          <td className="fw-semibold">{t.product_title}</td>
                          <td className="small">@{t.seller}</td>
                          <td className="small font-monospace">{t.buyer_phone}</td>
                          <td className="fw-semibold">Ksh {t.amount}</td>
                          <td>
                            <span className="badge" style={{ backgroundColor: badge.bg, color: badge.color }}>
                              {t.status}
                            </span>
                          </td>
                          <td className="small font-monospace">{t.mpesa_receipt_number || '—'}</td>
                          <td className="small text-secondary text-nowrap">{formatDate(t.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
