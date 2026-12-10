import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import ProductForm from '../components/ProductForm';
import SemesterPassCard from '../components/SemesterPassCard';
import { productService, authService } from '../services/api';

export default function AddProduct() {
  const navigate = useNavigate();
  const [user, setUser] = useState(() => authService.getCurrentUser());
  const [checkingQuota, setCheckingQuota] = useState(true);
  const [forcePassPrompt, setForcePassPrompt] = useState(false);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      navigate('/login');
      return;
    }

    let ignore = false;
    authService
      .refreshUser()
      .then((fresh) => {
        if (!ignore && fresh) {
          setUser(fresh);
        }
      })
      .catch(() => {
        // Keep cached user if refresh fails briefly
      })
      .finally(() => {
        if (!ignore) {
          setCheckingQuota(false);
        }
      });

    return () => {
      ignore = true;
    };
  }, [navigate]);

  const handlePassActivated = async () => {
    try {
      const fresh = await authService.refreshUser();
      if (fresh) setUser(fresh);
    } catch {
      // Fallback optimistic unlock
    }
    setForcePassPrompt(false);
  };

  const handleCreate = async (formData) => {
    try {
      const newProduct = await productService.createProduct(formData);
      navigate(`/products/${newProduct.id}`);
    } catch (err) {
      if (err.response?.status === 402 || err.response?.data?.code === 'QUOTA_EXCEEDED') {
        if (err.response?.data?.quota) {
          setUser((prev) => (prev ? { ...prev, quota: err.response.data.quota } : prev));
        }
        setForcePassPrompt(true);
        return;
      }
      throw err;
    }
  };

  if (checkingQuota) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border my-5" style={{ color: 'var(--accent-lime)' }} role="status"></div>
        <p className="text-secondary small">Checking your seller plan...</p>
      </div>
    );
  }

  const quota = user?.quota;

  if (forcePassPrompt || quota?.requires_pass) {
    return <SemesterPassCard quota={quota} onPassActivated={handlePassActivated} />;
  }

  const formatExpiry = (iso) =>
    iso
      ? new Date(iso).toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        })
      : '';

  const quotaBanner = quota ? (
    <div
      className="d-flex flex-wrap align-items-center justify-content-between gap-2 px-3 py-2 rounded-3 mb-4 small"
      style={{
        background: quota.has_semester_pass || quota.is_exempt ? '#f0fdf4' : '#f8fafc',
        border: `1px solid ${quota.has_semester_pass || quota.is_exempt ? '#bbf7d0' : 'var(--border-color)'}`,
        color: quota.has_semester_pass || quota.is_exempt ? '#166534' : 'var(--text-secondary)',
      }}
    >
      {quota.is_exempt ? (
        <span>
          <i className="bi bi-shield-check me-2" style={{ color: '#16a34a' }}></i>
          <strong>Staff Account</strong> &middot; Unlimited marketplace listings
        </span>
      ) : quota.has_semester_pass ? (
        <span>
          <i className="bi bi-patch-check-fill me-2" style={{ color: '#16a34a' }}></i>
          <strong>Semester Pass Active</strong> &middot; Unlimited listings until {formatExpiry(quota.pass_expires_at)}
        </span>
      ) : (
        <>
          <span>
            <i className="bi bi-tag me-2" style={{ color: '#16a34a' }}></i>
            <strong>Free Plan:</strong> {quota.listings_used ?? quota.active_listings} of {quota.free_limit} free listings used
          </span>
          <span className="fw-semibold" style={{ color: '#0f172a' }}>
            3rd+ item: Ksh 150 / semester
          </span>
        </>
      )}
    </div>
  ) : null;

  return (
    <ProductForm
      heading="Post a Listing"
      subheading="Pass on books, electronics, and room gear to verified peers on campus."
      submitLabel="PUBLISH ITEM TO MARKETPLACE"
      loadingLabel="PUBLISHING LISTING..."
      banner={quotaBanner}
      onSubmit={handleCreate}
    />
  );
}
