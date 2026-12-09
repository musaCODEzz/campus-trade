import { useState, useEffect, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { adminService, authService, productService } from '../services/api';
import { getCategoryLabel, PRODUCT_CATEGORIES } from '../constants/productOptions';

const STATUS_BADGE = {
  PAID: { bg: '#dcfce7', color: '#166534', dot: '#16a34a' },
  PENDING: { bg: '#fef3c7', color: '#92400e', dot: '#d97706' },
  FAILED: { bg: '#fee2e2', color: '#991b1b', dot: '#dc2626' },
};

const CHANNEL_BADGE = {
  PASS: { label: 'Semester Pass', bg: '#fef3c7', color: '#92400e', icon: 'bi-patch-check-fill' },
  CHATBOT: { label: 'CampusBot', bg: '#ecfdf5', color: '#047857', icon: 'bi-chat-dots' },
  CART: { label: 'Cart', bg: '#eff6ff', color: '#1d4ed8', icon: 'bi-bag-check' },
  DIRECT: { label: 'Direct', bg: '#f1f5f9', color: '#334155', icon: 'bi-person-check' },
};

const PAYOUT_BADGE = {
  NOT_REQUIRED: { label: 'Platform Fee', bg: '#ecfdf5', color: '#047857' },
  PENDING: { label: 'Pending Payout', bg: '#fef3c7', color: '#92400e' },
  SETTLED: { label: 'Settled', bg: '#dcfce7', color: '#166534' },
};

const DONUT_COLORS = {
  PAID: '#16a34a',
  PENDING: '#f59e0b',
  FAILED: '#ef4444',
};

const EVENT_STYLE = {
  payment: { icon: 'bi-phone-vibrate', bg: '#dcfce7', color: '#15803d' },
  listing: { icon: 'bi-tag', bg: '#e0f2fe', color: '#0369a1' },
  signup: { icon: 'bi-person-plus', bg: '#ede9fe', color: '#6d28d9' },
  message: { icon: 'bi-chat-left-dots', bg: '#fef3c7', color: '#b45309' },
};

function formatKsh(val) {
  const num = Number(val || 0);
  if (Number.isNaN(num)) return 'Ksh 0';
  return `Ksh ${num.toLocaleString('en-KE', { maximumFractionDigits: 0 })}`;
}

function formatDate(dateStr) {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatTimeAgo(dateStr) {
  if (!dateStr) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000));
  if (diffSec < 60) return 'Just now';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export default function AdminDashboard() {
  const navigate = useNavigate();
  const currentUser = authService.getCurrentUser();
  const isAdmin = Boolean(currentUser?.is_staff);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeView, setActiveView] = useState('overview'); // overview | inventory | users | payments | messages
  const [confirmProductId, setConfirmProductId] = useState(null);
  const [busyKey, setBusyKey] = useState(null);

  // View-specific filters
  const [inventorySearch, setInventorySearch] = useState('');
  const [inventoryCategory, setInventoryCategory] = useState('');
  const [inventoryFilter, setInventoryFilter] = useState('all'); // all | active | sold | flagged
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('ALL');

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
          setError('Could not load the admin dashboard. Make sure you are signed in with a staff account.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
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
      setError('Could not refresh the admin dashboard.');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteProduct = async (productId) => {
    setBusyKey(`product-${productId}`);
    try {
      await productService.deleteProduct(productId);
      setConfirmProductId(null);
      await loadDashboard();
    } catch {
      setError('Failed to remove listing.');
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
      setError(err.response?.data?.error || 'Could not update student status.');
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
          total_messages: Math.max(0, (prev.stats?.total_messages || 1) - 1),
        },
      }));
    } catch {
      setError('Could not delete contact message.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleTogglePayout = async (txnId) => {
    setBusyKey(`payout-${txnId}`);
    try {
      const updated = await adminService.settleTransaction(txnId);
      setData((prev) => ({
        ...prev,
        transactions: prev.transactions.map((t) =>
          t.id === txnId ? { ...t, payout_status: updated.payout_status } : t
        ),
      }));
    } catch (err) {
      setError(err.response?.data?.error || 'Could not update payout status.');
    } finally {
      setBusyKey(null);
    }
  };

  const handleExportCsv = () => {
    const txns = data?.transactions || [];
    const headers = ['ID', 'Item/Order', 'Channel', 'Seller', 'Buyer Phone', 'Amount (Ksh)', 'Status', 'Payout Status', 'Receipt', 'Date'];
    const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = txns.map((t) =>
      [
        t.id,
        t.product_title,
        t.channel || 'DIRECT',
        t.seller,
        t.buyer_phone,
        t.amount,
        t.status,
        t.payout_status || 'PENDING',
        t.mpesa_receipt_number || '',
        t.created_at,
      ]
        .map(escapeCell)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campustrade-mpesa-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const stats = data?.stats || {};
  const analytics = data?.analytics || {};
  const products = useMemo(() => data?.products || [], [data?.products]);
  const users = useMemo(() => data?.users || [], [data?.users]);
  const messages = useMemo(() => data?.messages || [], [data?.messages]);
  const transactions = useMemo(() => data?.transactions || [], [data?.transactions]);
  const flaggedListings = useMemo(() => analytics.flagged_listings || [], [analytics.flagged_listings]);
  const flaggedIds = useMemo(() => new Set(flaggedListings.map((f) => f.id)), [flaggedListings]);

  const filteredProducts = useMemo(() => {
    return products.filter((item) => {
      if (inventoryCategory && item.category !== inventoryCategory) return false;
      if (inventoryFilter === 'active' && item.is_sold) return false;
      if (inventoryFilter === 'sold' && !item.is_sold) return false;
      if (inventoryFilter === 'flagged' && !flaggedIds.has(item.id)) return false;
      if (inventorySearch.trim()) {
        const q = inventorySearch.trim().toLowerCase();
        if (
          !item.title.toLowerCase().includes(q) &&
          !item.seller.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [products, inventoryCategory, inventoryFilter, inventorySearch, flaggedIds]);

  const filteredTransactions = useMemo(() => {
    if (paymentStatusFilter === 'ALL') return transactions;
    return transactions.filter((t) => t.status === paymentStatusFilter);
  }, [transactions, paymentStatusFilter]);

  if (!isAdmin) return null;

  if (loading && !data) {
    return (
      <div className="ops-loading-screen">
        <div className="spinner-border" style={{ color: '#16a34a' }} role="status"></div>
        <p className="mt-3 fw-semibold" style={{ color: 'var(--text-secondary)' }}>
          Loading admin panel...
        </p>
      </div>
    );
  }

  const categoryBreakdown = analytics.category_breakdown || [];
  const paymentBreakdown = (analytics.payment_status_breakdown || []).filter((s) => s.count > 0);
  const channelBreakdown = analytics.channel_breakdown || [];
  const dailyTrend = analytics.daily_trend || [];
  const activityFeed = analytics.activity_feed || [];

  const pendingPaymentsCount = (analytics.payment_status_breakdown || []).find((s) => s.key === 'PENDING')?.count || 0;
  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  const navItems = [
    { id: 'overview', label: 'Overview', icon: 'bi-grid-1x2', badge: flaggedListings.length > 0 ? `${flaggedListings.length}!` : null, badgeTone: 'warn' },
    { id: 'inventory', label: 'Listings', icon: 'bi-box-seam', badge: products.length },
    { id: 'payments', label: 'M-Pesa Payments', icon: 'bi-phone', badge: transactions.length },
    { id: 'users', label: 'Students', icon: 'bi-people', badge: users.length },
    { id: 'messages', label: 'Messages', icon: 'bi-envelope', badge: messages.length },
  ];

  return (
    <div className="ops-shell">
      {/* ─── Left Admin Sidebar ─── */}
      <aside className="ops-sidebar" aria-label="Admin navigation">
        <div>
          <div className="ops-brand-block">
            <div className="d-flex align-items-center gap-2">
              <span className="ops-brand-mark">
                <i className="bi bi-shop"></i>
              </span>
              <div>
                <div className="ops-brand-title">CampusTrade</div>
                <div className="ops-brand-sub">
                  Staff Panel &middot; @{currentUser.username}
                </div>
              </div>
            </div>
          </div>

          <nav className="ops-nav">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`ops-nav-btn ${activeView === item.id ? 'active' : ''}`}
                onClick={() => setActiveView(item.id)}
              >
                <span className="d-flex align-items-center gap-2">
                  <i className={`bi ${item.icon}`}></i>
                  <span>{item.label}</span>
                </span>
                {item.badge !== null && item.badge !== undefined && (
                  <span className={`ops-nav-pill ${item.badgeTone === 'warn' ? 'warn' : ''}`}>
                    {item.badge}
                  </span>
                )}
              </button>
            ))}
          </nav>

          {/* Real Live Summary */}
          <div className="ops-stack-box">
            <div className="ops-stack-title">SUMMARY</div>
            <div className="ops-stack-row">
              <span>Active listings</span>
              <span className="ops-health-ok">{stats.active_products ?? 0}</span>
            </div>
            <div className="ops-stack-row">
              <span>Active Passes</span>
              <span className="ops-health-ok">{analytics.active_passes_count ?? 0}</span>
            </div>
            <div className="ops-stack-row">
              <span>Pass Revenue</span>
              <span className="ops-health-ok">{formatKsh(analytics.pass_revenue)}</span>
            </div>
            <div className="ops-stack-row">
              <span>Pending M-Pesa</span>
              <span className="ops-health-ok">{pendingPaymentsCount}</span>
            </div>
          </div>
        </div>

        <div className="ops-sidebar-footer">
          <button type="button" onClick={handleExportCsv} className="ops-side-action">
            <i className="bi bi-download"></i>
            Export CSV
          </button>
          <button type="button" onClick={loadDashboard} className="ops-side-action">
            <i className={`bi bi-arrow-clockwise ${loading ? 'spin' : ''}`}></i>
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <Link to="/products" className="ops-side-action subtle">
            <i className="bi bi-arrow-left"></i>
            Back to Site
          </Link>
        </div>
      </aside>

      {/* ─── Main Workspace ─── */}
      <div className="ops-main">
        {/* Top Header */}
        <header className="ops-topbar">
          <div>
            <div className="ops-eyebrow">{todayLabel}</div>
            <h1 className="ops-page-title">
              {activeView === 'overview' && 'Overview'}
              {activeView === 'inventory' && 'Marketplace Listings'}
              {activeView === 'payments' && 'M-Pesa Payments'}
              {activeView === 'users' && 'Students'}
              {activeView === 'messages' && 'Student Messages'}
            </h1>
          </div>

          <div className="d-flex flex-wrap align-items-center gap-2">
            <button type="button" onClick={handleExportCsv} className="btn btn-sm btn-outline-dark fw-semibold">
              <i className="bi bi-filetype-csv me-1"></i> Export CSV
            </button>
            <button type="button" onClick={loadDashboard} className="btn btn-sm btn-success fw-semibold">
              <i className="bi bi-arrow-clockwise me-1"></i> Refresh
            </button>
          </div>
        </header>

        {/* Mobile Section Switcher */}
        <div className="ops-mobile-nav">
          {navItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`ops-mobile-pill ${activeView === item.id ? 'active' : ''}`}
              onClick={() => setActiveView(item.id)}
            >
              <i className={`bi ${item.icon}`}></i>
              <span>{item.label}</span>
            </button>
          ))}
        </div>

        {error && (
          <div className="alert alert-danger d-flex align-items-center gap-2 mb-4">
            <i className="bi bi-exclamation-triangle-fill"></i>
            <span>{error}</span>
          </div>
        )}

        {/* ════════════════ VIEW 1: COMMAND CENTER OVERVIEW ════════════════ */}
        {activeView === 'overview' && (
          <div className="d-flex flex-column gap-4">
            {/* Price Check Moderation Alert */}
            {flaggedListings.length > 0 && (
              <section className="ops-alert-radar" aria-label="Listings flagged for review">
                <div className="d-flex align-items-center gap-2 mb-2">
                  <span className="ops-radar-badge">
                    <i className="bi bi-exclamation-circle me-1"></i>
                    NEEDS REVIEW
                  </span>
                  <span className="fw-bold small" style={{ color: '#7c2d12' }}>
                    {flaggedListings.length} listing{flaggedListings.length > 1 ? 's' : ''} with an unusually high price
                  </span>
                </div>
                <div className="d-flex flex-column gap-2">
                  {flaggedListings.map((flag) => (
                    <div key={flag.id} className="ops-flag-row">
                      <div>
                        <span className="fw-bold text-dark">{flag.title}</span>
                        <span className="mx-2 text-secondary">&bull;</span>
                        <span className="fw-bold text-danger">{formatKsh(flag.price)}</span>
                        <span className="mx-2 text-secondary">&bull;</span>
                        <span className="small text-secondary">by @{flag.seller}</span>
                        <div className="small" style={{ color: '#9a3412' }}>{flag.reason}</div>
                      </div>
                      <div className="d-flex gap-2">
                        <Link to={`/products/${flag.id}`} className="btn btn-sm btn-outline-dark">
                          Inspect
                        </Link>
                        {confirmProductId === flag.id ? (
                          <button
                            type="button"
                            disabled={busyKey === `product-${flag.id}`}
                            onClick={() => handleDeleteProduct(flag.id)}
                            className="btn btn-sm btn-danger"
                          >
                            Confirm Remove
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmProductId(flag.id)}
                            className="btn btn-sm btn-outline-danger"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Asymmetric Bento Row 1: 8-Col Dark Financial Pulse + 4-Col Payment Funnel Donut */}
            <div className="row g-4">
              <div className="col-xl-8">
                <section className="ops-hero-card">
                  <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-start gap-3 mb-4">
                    <div>
                      <div className="ops-hero-kicker">M-PESA REVENUE</div>
                      <div className="ops-hero-amount">{formatKsh(stats.paid_revenue)}</div>
                      <div className="ops-hero-sub">
                        Confirmed across {analytics.paid_count || 0} of {stats.total_transactions || 0} STK prompts
                        ({analytics.conversion_rate ?? 0}% completion)
                      </div>
                    </div>

                    <div className="ops-hero-metrics">
                      <div className="ops-hero-mini">
                        <span>Semester Passes</span>
                        <strong>{formatKsh(analytics.pass_revenue)}</strong>
                      </div>
                      <div className="ops-hero-mini">
                        <span>Active Inventory</span>
                        <strong>{formatKsh(analytics.inventory_value)}</strong>
                      </div>
                      <div className="ops-hero-mini">
                        <span>Pending Payouts</span>
                        <strong>{formatKsh(analytics.pending_payouts_total)}</strong>
                      </div>
                    </div>
                  </div>

                  {/* Checkout Channel Attribution Chips */}
                  <div className="d-flex flex-wrap gap-2 mb-3">
                    {channelBreakdown.map((ch) => (
                      <div key={ch.channel} className="ops-channel-chip">
                        <span className="opacity-75">{ch.label}:</span>
                        <strong>{ch.count} prompt{ch.count === 1 ? '' : 's'}</strong>
                      </div>
                    ))}
                  </div>

                  {/* 7-Day Activity Area Chart */}
                  <div style={{ width: '100%', height: 220 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={dailyTrend} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                        <defs>
                          <linearGradient id="gradListings" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#22c55e" stopOpacity={0.45} />
                            <stop offset="95%" stopColor="#22c55e" stopOpacity={0.02} />
                          </linearGradient>
                          <linearGradient id="gradPrompts" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#38bdf8" stopOpacity={0.4} />
                            <stop offset="95%" stopColor="#38bdf8" stopOpacity={0.02} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                        <XAxis dataKey="label" stroke="#94a3b8" tick={{ fontSize: 12 }} />
                        <YAxis allowDecimals={false} stroke="#94a3b8" tick={{ fontSize: 12 }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: '#0f172a',
                            border: '1px solid rgba(255,255,255,0.14)',
                            borderRadius: '10px',
                            color: '#f8fafc',
                            fontSize: '0.82rem',
                          }}
                        />
                        <Area
                          type="monotone"
                          dataKey="listings"
                          name="New Listings"
                          stroke="#22c55e"
                          strokeWidth={2.5}
                          fill="url(#gradListings)"
                        />
                        <Area
                          type="monotone"
                          dataKey="prompts"
                          name="M-Pesa Prompts"
                          stroke="#38bdf8"
                          strokeWidth={2.5}
                          fill="url(#gradPrompts)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              <div className="col-xl-4">
                <section className="ops-panel h-100 d-flex flex-column justify-content-between">
                  <div>
                    <div className="d-flex justify-content-between align-items-center mb-1">
                      <h2 className="ops-panel-title mb-0">M-Pesa Funnel</h2>
                      <span className="small text-secondary">{stats.total_transactions || 0} total</span>
                    </div>
                    <p className="small text-secondary mb-3">
                      Breakdown of Safaricom Daraja STK callbacks
                    </p>
                  </div>

                  {paymentBreakdown.length > 0 ? (
                    <div className="position-relative" style={{ width: '100%', height: 195 }}>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={paymentBreakdown}
                            dataKey="count"
                            nameKey="name"
                            cx="50%"
                            cy="50%"
                            innerRadius={56}
                            outerRadius={80}
                            paddingAngle={4}
                          >
                            {paymentBreakdown.map((entry) => (
                              <Cell key={entry.key} fill={DONUT_COLORS[entry.key] || '#94a3b8'} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(val, name) => [`${val} prompt(s)`, name]}
                            contentStyle={{ borderRadius: '8px', fontSize: '0.82rem' }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="ops-donut-center">
                        <div className="fw-bolder" style={{ fontSize: '1.3rem', color: 'var(--text-primary)' }}>
                          {analytics.conversion_rate ?? 0}%
                        </div>
                        <div className="small text-secondary" style={{ fontSize: '0.7rem' }}>
                          Paid Rate
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-5 text-secondary small">
                      No M-Pesa prompts recorded yet.
                    </div>
                  )}

                  <div className="d-flex flex-column gap-2 mt-3">
                    {(analytics.payment_status_breakdown || []).map((row) => (
                      <div key={row.key} className="d-flex justify-content-between align-items-center small">
                        <span className="d-flex align-items-center gap-2">
                          <span
                            style={{
                              width: '10px',
                              height: '10px',
                              borderRadius: '50%',
                              background: DONUT_COLORS[row.key],
                              display: 'inline-block',
                            }}
                          ></span>
                          <span className="fw-semibold">{row.name}</span>
                        </span>
                        <span className="text-secondary">
                          <strong className="text-dark">{row.count}</strong> &middot; {formatKsh(row.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
            </div>

            {/* Asymmetric Bento Row 2: 7-Col Category Bar Chart + 5-Col Live Activity Timeline */}
            <div className="row g-4">
              <div className="col-lg-7">
                <section className="ops-panel h-100">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <h2 className="ops-panel-title mb-0">Catalog Supply by Category</h2>
                    <button
                      type="button"
                      className="btn btn-link btn-sm text-success fw-semibold p-0 text-decoration-none"
                      onClick={() => setActiveView('inventory')}
                    >
                      Manage all &rarr;
                    </button>
                  </div>
                  <p className="small text-secondary mb-3">
                    Active vs. sold listings distributed across all 6 campus categories
                  </p>

                  <div style={{ width: '100%', height: 255 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={categoryBreakdown} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#475569' }} />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                        <Tooltip
                          contentStyle={{
                            borderRadius: '10px',
                            border: '1px solid #e2e8f0',
                            fontSize: '0.82rem',
                          }}
                          formatter={(value, name, props) => {
                            if (name === 'Active') {
                              return [`${value} (${formatKsh(props.payload.value)})`, 'Active'];
                            }
                            return [value, name];
                          }}
                        />
                        <Bar dataKey="active" name="Active" fill="#16a34a" radius={[6, 6, 0, 0]} maxBarSize={36} />
                        <Bar dataKey="sold" name="Sold" fill="#0f172a" radius={[6, 6, 0, 0]} maxBarSize={36} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </section>
              </div>

              <div className="col-lg-5">
                <section className="ops-panel h-100">
                  <div className="d-flex justify-content-between align-items-center mb-3">
                    <h2 className="ops-panel-title mb-0">Recent Activity</h2>
                    <span className="small text-secondary">Latest {activityFeed.length} events</span>
                  </div>

                  {activityFeed.length === 0 ? (
                    <p className="small text-secondary text-center py-4 mb-0">No campus activity yet.</p>
                  ) : (
                    <div className="ops-timeline">
                      {activityFeed.map((ev) => {
                        const style = EVENT_STYLE[ev.type] || EVENT_STYLE.listing;
                        return (
                          <div key={ev.id} className="ops-timeline-item">
                            <span
                              className="ops-timeline-icon"
                              style={{ backgroundColor: style.bg, color: style.color }}
                            >
                              <i className={`bi ${style.icon}`}></i>
                            </span>
                            <div className="flex-grow-1 min-w-0">
                              <div className="fw-semibold small text-truncate" style={{ color: 'var(--text-primary)' }}>
                                {ev.title}
                              </div>
                              <div className="text-secondary text-truncate" style={{ fontSize: '0.78rem' }}>
                                {ev.subtitle}
                              </div>
                            </div>
                            <span className="text-secondary text-nowrap" style={{ fontSize: '0.72rem' }}>
                              {formatTimeAgo(ev.timestamp)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              </div>
            </div>
          </div>
        )}

        {/* ════════════════ VIEW 2: INVENTORY CONTROL ════════════════ */}
        {activeView === 'inventory' && (
          <section className="ops-panel">
            <div className="d-flex flex-column flex-md-row gap-2 justify-content-between align-items-md-center mb-4">
              <div className="d-flex flex-wrap gap-2">
                {[
                  { id: 'all', label: `All (${products.length})` },
                  { id: 'active', label: `Active (${stats.active_products || 0})` },
                  { id: 'sold', label: `Sold (${stats.sold_products || 0})` },
                  { id: 'flagged', label: `Flagged (${flaggedListings.length})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`category-pill ${inventoryFilter === f.id ? 'active' : ''}`}
                    style={{ padding: '5px 14px', fontSize: '0.8rem' }}
                    onClick={() => setInventoryFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>

              <div className="d-flex gap-2">
                <select
                  aria-label="Filter by category"
                  className="form-select form-select-sm"
                  style={{ maxWidth: '170px' }}
                  value={inventoryCategory}
                  onChange={(e) => setInventoryCategory(e.target.value)}
                >
                  <option value="">All Categories</option>
                  {PRODUCT_CATEGORIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  type="search"
                  aria-label="Search listings"
                  className="form-control form-control-sm"
                  style={{ maxWidth: '210px' }}
                  placeholder="Search item or @seller..."
                  value={inventorySearch}
                  onChange={(e) => setInventorySearch(e.target.value)}
                />
              </div>
            </div>

            {filteredProducts.length === 0 ? (
              <p className="text-secondary text-center py-4 mb-0">No listings match the current filters.</p>
            ) : (
              <div className="table-responsive" tabIndex={0} role="region" aria-label="Inventory table">
                <table className="table align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Listing</th>
                      <th scope="col">Category</th>
                      <th scope="col">Price</th>
                      <th scope="col">Seller</th>
                      <th scope="col">Status</th>
                      <th scope="col" className="text-end">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredProducts.map((item) => {
                      const isFlagged = flaggedIds.has(item.id);
                      return (
                        <tr key={item.id} className={isFlagged ? 'table-warning' : ''}>
                          <td>
                            <div className="d-flex align-items-center gap-2">
                              {item.images?.[0]?.image ? (
                                <img
                                  src={item.images[0].image}
                                  alt={item.title}
                                  style={{ width: '42px', height: '42px', objectFit: 'cover', borderRadius: '8px' }}
                                />
                              ) : (
                                <div
                                  className="d-flex align-items-center justify-content-center"
                                  style={{ width: '42px', height: '42px', borderRadius: '8px', background: '#f1f5f9', color: '#94a3b8' }}
                                >
                                  <i className="bi bi-image"></i>
                                </div>
                              )}
                              <div>
                                <Link to={`/products/${item.id}`} className="fw-semibold d-block" style={{ color: 'var(--text-primary)' }}>
                                  {item.title}
                                </Link>
                                {isFlagged && (
                                  <span className="badge bg-danger-subtle text-danger" style={{ fontSize: '0.68rem' }}>
                                    <i className="bi bi-exclamation-triangle me-1"></i>Price Outlier
                                  </span>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="small text-secondary">{getCategoryLabel(item.category)}</td>
                          <td className="fw-bold" style={{ color: isFlagged ? '#dc2626' : 'var(--accent-lime)' }}>
                            {formatKsh(item.price)}
                          </td>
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
                              <div className="d-inline-flex gap-1">
                                <Link
                                  to={`/products/${item.id}/edit`}
                                  className="btn btn-outline-secondary btn-sm"
                                  aria-label={`Edit ${item.title}`}
                                >
                                  <i className="bi bi-pencil"></i>
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => setConfirmProductId(item.id)}
                                  className="btn btn-outline-danger btn-sm"
                                  aria-label={`Delete ${item.title}`}
                                >
                                  <i className="bi bi-trash"></i>
                                </button>
                              </div>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ════════════════ VIEW 3: M-PESA RECONCILIATION LEDGER ════════════════ */}
        {activeView === 'payments' && (
          <section className="ops-panel">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
              <div className="d-flex flex-wrap gap-2">
                {['ALL', 'PAID', 'PENDING', 'FAILED'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    className={`category-pill ${paymentStatusFilter === st ? 'active' : ''}`}
                    style={{ padding: '5px 14px', fontSize: '0.8rem' }}
                    onClick={() => setPaymentStatusFilter(st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
              <button type="button" onClick={handleExportCsv} className="btn btn-sm btn-outline-success fw-semibold">
                <i className="bi bi-download me-1"></i> Download Reconciliation CSV
              </button>
            </div>

            {filteredTransactions.length === 0 ? (
              <p className="text-secondary text-center py-4 mb-0">No M-Pesa transactions match this filter.</p>
            ) : (
              <div className="table-responsive" tabIndex={0} role="region" aria-label="M-Pesa transactions ledger">
                <table className="table align-middle mb-0">
                  <thead>
                    <tr>
                      <th scope="col">Order / Item</th>
                      <th scope="col">Channel</th>
                      <th scope="col">User / Seller</th>
                      <th scope="col">Phone</th>
                      <th scope="col">Amount</th>
                      <th scope="col">Status</th>
                      <th scope="col">Payout</th>
                      <th scope="col">Receipt</th>
                      <th scope="col">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTransactions.map((t) => {
                      const badge = STATUS_BADGE[t.status] || STATUS_BADGE.PENDING;
                      const ch = CHANNEL_BADGE[t.channel] || CHANNEL_BADGE.DIRECT;
                      const payout = PAYOUT_BADGE[t.payout_status] || PAYOUT_BADGE.PENDING;
                      const isPass = t.channel === 'PASS';
                      return (
                        <tr key={t.id}>
                          <td className="fw-semibold">{t.product_title}</td>
                          <td>
                            <span
                              className="badge d-inline-flex align-items-center gap-1"
                              style={{ backgroundColor: ch.bg, color: ch.color }}
                            >
                              <i className={`bi ${ch.icon}`}></i>
                              {ch.label}
                            </span>
                          </td>
                          <td className="small">@{t.seller}</td>
                          <td className="small font-monospace">{t.buyer_phone}</td>
                          <td className="fw-bold">{formatKsh(t.amount)}</td>
                          <td>
                            <span className="badge" style={{ backgroundColor: badge.bg, color: badge.color }}>
                              {t.status}
                            </span>
                          </td>
                          <td>
                            {isPass ? (
                              <span
                                className="badge"
                                style={{ backgroundColor: PAYOUT_BADGE.NOT_REQUIRED.bg, color: PAYOUT_BADGE.NOT_REQUIRED.color }}
                              >
                                Platform Fee
                              </span>
                            ) : t.status === 'PAID' ? (
                              <div className="d-flex align-items-center gap-1">
                                <span className="badge" style={{ backgroundColor: payout.bg, color: payout.color }}>
                                  {payout.label}
                                </span>
                                <button
                                  type="button"
                                  disabled={busyKey === `payout-${t.id}`}
                                  onClick={() => handleTogglePayout(t.id)}
                                  className="btn btn-outline-secondary btn-sm py-0 px-2"
                                  style={{ fontSize: '0.72rem' }}
                                >
                                  {t.payout_status === 'SETTLED' ? 'Undo' : 'Settle'}
                                </button>
                              </div>
                            ) : (
                              <span className="text-secondary small">—</span>
                            )}
                          </td>
                          <td className="small font-monospace fw-semibold">{t.mpesa_receipt_number || '—'}</td>
                          <td className="small text-secondary text-nowrap">{formatDate(t.created_at)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ════════════════ VIEW 4: STUDENT DIRECTORY ════════════════ */}
        {activeView === 'users' && (
          <section className="ops-panel">
            <div className="table-responsive" tabIndex={0} role="region" aria-label="Registered students directory">
              <table className="table align-middle mb-0">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    <th scope="col">Email</th>
                    <th scope="col">Role</th>
                    <th scope="col">Plan</th>
                    <th scope="col">Listings</th>
                    <th scope="col">Joined</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="text-end">Moderation</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div className="d-flex align-items-center gap-2">
                          <span className="ops-user-avatar">
                            {u.username.slice(0, 2).toUpperCase()}
                          </span>
                          <span className="fw-semibold">@{u.username}</span>
                        </div>
                      </td>
                      <td className="small text-secondary">{u.email || '—'}</td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            backgroundColor: u.is_staff ? '#dcfce7' : '#f1f5f9',
                            color: u.is_staff ? '#166534' : '#334155',
                          }}
                        >
                          {u.is_staff ? 'Staff Admin' : 'Student'}
                        </span>
                      </td>
                      <td>
                        {u.is_staff ? (
                          <span className="small text-secondary">Unlimited</span>
                        ) : u.has_semester_pass ? (
                          <span className="badge" style={{ backgroundColor: '#fef3c7', color: '#92400e' }}>
                            Semester Pass
                          </span>
                        ) : (
                          <span className="small text-secondary">
                            Free ({u.active_listings ?? 0}/2)
                          </span>
                        )}
                      </td>
                      <td className="fw-semibold">{u.listing_count}</td>
                      <td className="small text-secondary text-nowrap">{formatDate(u.date_joined)}</td>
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
                          {u.id === currentUser.id ? 'Current Admin' : u.is_active ? 'Suspend' : 'Reactivate'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ════════════════ VIEW 5: STUDENT SUPPORT INBOX ════════════════ */}
        {activeView === 'messages' && (
          <section className="d-flex flex-column gap-3">
            {messages.length === 0 ? (
              <div className="ops-panel text-center py-5 text-secondary">
                <i className="bi bi-inbox display-5 d-block mb-2"></i>
                Inbox is all clear — no student messages waiting.
              </div>
            ) : (
              messages.map((m) => (
                <article key={m.id} className="ops-panel d-flex flex-column flex-md-row justify-content-between gap-3">
                  <div>
                    <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                      <span className="fw-bold">{m.name}</span>
                      <a href={`mailto:${m.email}`} className="small" style={{ color: 'var(--accent-lime)' }}>
                        {m.email}
                      </a>
                      <span className="small text-secondary">&bull; {formatDate(m.created_at)}</span>
                    </div>
                    <p className="mb-0" style={{ color: 'var(--text-secondary)', fontSize: '0.94rem' }}>
                      {m.message}
                    </p>
                  </div>
                  <div className="d-flex align-items-start gap-2 flex-shrink-0">
                    <a href={`mailto:${m.email}?subject=CampusTrade%20Support`} className="btn btn-sm btn-outline-success">
                      <i className="bi bi-reply me-1"></i> Reply
                    </a>
                    <button
                      type="button"
                      disabled={busyKey === `msg-${m.id}`}
                      onClick={() => handleDeleteMessage(m.id)}
                      className="btn btn-sm btn-outline-danger"
                    >
                      <i className="bi bi-check2 me-1"></i> Resolve
                    </button>
                  </div>
                </article>
              ))
            )}
          </section>
        )}
      </div>
    </div>
  );
}
