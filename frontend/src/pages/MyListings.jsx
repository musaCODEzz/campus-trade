import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { authService, productService } from '../services/api';
import { getCategoryLabel, getConditionLabel } from '../constants/productOptions';

export default function MyListings() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [counts, setCounts] = useState({ total: 0, active: 0, sold: 0 });
  const [quota, setQuota] = useState(null);
  const [filter, setFilter] = useState('all'); // all | active | sold
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      navigate('/login');
      return;
    }

    let ignore = false;
    productService
      .getMyProducts()
      .then((res) => {
        if (!ignore) {
          setProducts(res.products || []);
          setCounts(res.counts || { total: 0, active: 0, sold: 0 });
          setQuota(res.quota || null);
          setError('');
        }
      })
      .catch(() => {
        if (!ignore) {
          setError('Unable to load your listings right now. Please refresh.');
        }
      })
      .finally(() => {
        if (!ignore) setLoading(false);
      });

    return () => {
      ignore = true;
    };
  }, [navigate]);

  const reloadListings = async () => {
    try {
      const res = await productService.getMyProducts();
      setProducts(res.products || []);
      setCounts(res.counts || { total: 0, active: 0, sold: 0 });
      setQuota(res.quota || null);
    } catch {
      setError('Could not refresh listings.');
    }
  };

  const handleToggleSold = async (item) => {
    setBusyId(item.id);
    setError('');
    try {
      await productService.updateProduct(item.id, { is_sold: !item.is_sold });
      await reloadListings();
    } catch {
      setError('Could not update listing status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id) => {
    setBusyId(id);
    setError('');
    try {
      await productService.deleteProduct(id);
      setConfirmDeleteId(null);
      await reloadListings();
    } catch {
      setError('Could not delete listing.');
    } finally {
      setBusyId(null);
    }
  };

  const visibleProducts = products.filter((p) => {
    if (filter === 'active') return !p.is_sold;
    if (filter === 'sold') return p.is_sold;
    return true;
  });

  const formatExpiry = (iso) =>
    iso
      ? new Date(iso).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : '';

  return (
    <div className="container py-5">
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '2.4rem', fontWeight: '800', letterSpacing: '-0.8px', color: 'var(--text-primary)' }}>
            My Listings<span style={{ color: 'var(--accent-lime)' }}>.</span>
          </h1>
          <p className="mb-0" style={{ color: 'var(--text-secondary)', fontSize: '0.98rem' }}>
            Manage your active posts, mark sold campus items, and track your Seller Plan.
          </p>
        </div>

        <Link to="/products/add" className="btn-lime align-self-start">
          <i className="bi bi-plus-lg"></i> Post New Item
        </Link>
      </div>

      {/* Seller Plan Summary Card */}
      {quota && (
        <div
          className="p-4 rounded-3 mb-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3"
          style={{
            background: quota.has_semester_pass || quota.is_exempt ? 'var(--soft-green-bg)' : 'var(--card-bg)',
            border: `1px solid ${quota.has_semester_pass || quota.is_exempt ? 'var(--soft-green-border)' : 'var(--border-color)'}`,
          }}
        >
          <div>
            {quota.is_exempt ? (
              <>
                <div className="fw-bold" style={{ color: 'var(--text-primary)' }}>
                  <i className="bi bi-shield-check me-2" style={{ color: 'var(--accent-lime)' }}></i>
                  Staff Account &middot; Unlimited Listings
                </div>
                <div className="small" style={{ color: 'var(--soft-green-text)' }}>
                  You have full moderation and unlimited listing access.
                </div>
              </>
            ) : quota.has_semester_pass ? (
              <>
                <div className="fw-bold" style={{ color: 'var(--text-primary)' }}>
                  <i className="bi bi-patch-check-fill me-2" style={{ color: 'var(--accent-lime)' }}></i>
                  Semester Pass Active
                </div>
                <div className="small" style={{ color: 'var(--soft-green-text)' }}>
                  Unlimited campus listings unlocked until {formatExpiry(quota.pass_expires_at)}.
                </div>
              </>
            ) : (
              <>
                <div className="fw-bold" style={{ color: 'var(--text-primary)' }}>
                  Free Seller Plan: {quota.listings_used} of {quota.free_limit} free listings used
                </div>
                <div className="small" style={{ color: 'var(--text-secondary)' }}>
                  {quota.requires_pass
                    ? 'Free limit reached. Unlock unlimited listings for 4 months with a Ksh 150 Semester Pass.'
                    : `You have ${quota.remaining_free} free listing remaining before the Ksh 150 Semester Pass applies.`}
                </div>
              </>
            )}
          </div>

          {!quota.is_exempt && !quota.has_semester_pass && quota.requires_pass && (
            <Link to="/products/add" className="btn-lime text-nowrap">
              <i className="bi bi-phone-vibrate"></i> Unlock Semester Pass (Ksh 150)
            </Link>
          )}
        </div>
      )}

      {error && (
        <div role="alert" className="alert alert-danger py-2 px-3 small mb-4">
          <i className="bi bi-exclamation-triangle-fill me-2"></i>
          {error}
        </div>
      )}

      {/* Filter Pills */}
      <div className="d-flex flex-wrap gap-2 mb-4">
        {[
          { id: 'all', label: `All (${counts.total})` },
          { id: 'active', label: `Active (${counts.active})` },
          { id: 'sold', label: `Sold (${counts.sold})` },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`category-pill ${filter === tab.id ? 'active' : ''}`}
            onClick={() => setFilter(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border" style={{ color: 'var(--accent-lime)' }} role="status"></div>
          <p className="text-secondary small mt-3">Loading your listings...</p>
        </div>
      ) : visibleProducts.length === 0 ? (
        <div
          className="text-center py-5 rounded-3 p-4"
          style={{ background: 'var(--card-bg)', border: '1px solid var(--border-color)' }}
        >
          <i className="bi bi-box-seam display-4" style={{ color: 'var(--text-secondary)' }}></i>
          <h2 className="h5 fw-bold mt-3 mb-2" style={{ color: 'var(--text-primary)' }}>
            No {filter === 'all' ? '' : filter} listings yet
          </h2>
          <p className="small mb-4" style={{ color: 'var(--text-secondary)' }}>
            Ready to pass on a textbook, calculator, or hostel item? Post it in under a minute.
          </p>
          <Link to="/products/add" className="btn-lime">
            Post Your First Item
          </Link>
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {visibleProducts.map((item) => (
            <div
              key={item.id}
              className="p-3 rounded-3 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3"
              style={{ background: 'var(--card-bg)', border: '1px solid var(--border-color)' }}
            >
              <div className="d-flex align-items-center gap-3 min-w-0">
                {item.images?.[0]?.image ? (
                  <img
                    src={item.images[0].image}
                    alt={item.title}
                    style={{ width: '72px', height: '72px', objectFit: 'cover', borderRadius: '8px', flexShrink: 0 }}
                  />
                ) : (
                  <div
                    className="d-flex align-items-center justify-content-center ct-surface-muted"
                    style={{ width: '72px', height: '72px', borderRadius: '8px', color: 'var(--text-secondary)', flexShrink: 0 }}
                  >
                    <i className="bi bi-image fs-4"></i>
                  </div>
                )}

                <div className="min-w-0">
                  <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                    <span
                      className="badge"
                      style={{
                        backgroundColor: item.is_sold ? 'var(--surface-muted)' : 'var(--soft-green-bg)',
                        color: item.is_sold ? 'var(--text-secondary)' : 'var(--soft-green-text)',
                      }}
                    >
                      {item.is_sold ? 'Sold' : 'Active'}
                    </span>
                    <span className="small fw-semibold" style={{ color: 'var(--text-secondary)' }}>
                      {getCategoryLabel(item.category)} &middot; {getConditionLabel(item.condition)}
                    </span>
                  </div>

                  <Link
                    to={`/products/${item.id}`}
                    className="fw-bold d-block text-truncate"
                    style={{ color: 'var(--text-primary)', fontSize: '1.05rem' }}
                  >
                    {item.title}
                  </Link>
                  <div className="fw-bold mt-1" style={{ color: 'var(--accent-lime)' }}>
                    Ksh {item.price}
                  </div>
                </div>
              </div>

              <div className="d-flex flex-wrap align-items-center gap-2 flex-shrink-0">
                <button
                  type="button"
                  disabled={busyId === item.id}
                  onClick={() => handleToggleSold(item)}
                  className={item.is_sold ? 'btn btn-sm btn-outline-success' : 'btn btn-sm btn-success'}
                >
                  <i className={`bi ${item.is_sold ? 'bi-arrow-counterclockwise' : 'bi-check2-circle'} me-1`}></i>
                  {item.is_sold ? 'Relist' : 'Mark Sold'}
                </button>

                <Link to={`/products/${item.id}/edit`} className="btn btn-sm btn-outline-secondary">
                  <i className="bi bi-pencil me-1"></i>Edit
                </Link>

                {confirmDeleteId === item.id ? (
                  <div className="d-inline-flex gap-1">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => handleDelete(item.id)}
                      className="btn btn-sm btn-danger"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="btn btn-sm btn-outline-secondary"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="btn btn-sm btn-outline-danger"
                    aria-label={`Delete ${item.title}`}
                  >
                    <i className="bi bi-trash"></i>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
