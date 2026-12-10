import { useState, useEffect } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { productService, authService } from '../services/api';
import { getCategoryLabel, getConditionLabel } from '../constants/productOptions';
import { useCart } from '../context/useCart';

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart, isInCart, openDrawer } = useCart();
  const [addingToCart, setAddingToCart] = useState(false);

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeImgIndex, setActiveImgIndex] = useState(0);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState(null);
  const [togglingSold, setTogglingSold] = useState(false);

  useEffect(() => {
    const fetchProduct = async () => {
      setLoading(true);
      setError(null);
      setActiveImgIndex(0);
      try {
        const data = await productService.getProduct(id);
        setProduct(data);
      } catch {
        setError('This item could not be found. It may have been removed.');
      } finally {
        setLoading(false);
      }
    };
    fetchProduct();
  }, [id]);

  const formatDate = (dateString) => {
    if (!dateString) return '';
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  const handleDelete = async () => {
    setDeleting(true);
    setDeleteError(null);
    try {
      await productService.deleteProduct(product.id);
      navigate('/products');
    } catch {
      setDeleteError('Could not delete this listing. Please try again.');
      setDeleting(false);
    }
  };

  const handleToggleSold = async () => {
    setTogglingSold(true);
    setDeleteError(null);
    try {
      const updated = await productService.updateProduct(product.id, {
        is_sold: !product.is_sold,
      });
      setProduct(updated);
    } catch {
      setDeleteError('Could not update listing status. Please try again.');
    } finally {
      setTogglingSold(false);
    }
  };

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border my-5" style={{ color: 'var(--accent-lime)' }} role="status"></div>
        <p className="text-secondary">Loading item details...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container py-5 text-center">
        <div className="display-1 mb-3" style={{ color: 'var(--text-secondary)' }}>
          <i className="bi bi-search"></i>
        </div>
        <h2 className="mb-3" style={{ color: 'var(--text-primary)' }}>Item Not Found</h2>
        <p className="text-secondary mb-4">{error}</p>
        <button onClick={() => navigate('/products')} className="btn-lime">
          <i className="bi bi-arrow-left me-1"></i> Back to Marketplace
        </button>
      </div>
    );
  }

  const currentUser = authService.getCurrentUser();
  const isOwner = Boolean(currentUser && currentUser.username === product.seller);
  const canManage = isOwner || Boolean(currentUser?.is_staff);
  const inCart = isInCart(product.id);
  const images = product.images || [];
  const activeImage = images[activeImgIndex]?.image;

  const handleAddToCart = async () => {
    if (inCart) {
      openDrawer();
      return;
    }
    setAddingToCart(true);
    const res = await addToCart(product.id);
    setAddingToCart(false);
    if (res.requiresAuth) {
      navigate('/login');
    } else if (res.ok) {
      openDrawer();
    }
  };

  const mailtoHref = product.seller_email
    ? `mailto:${product.seller_email}?subject=${encodeURIComponent(`CampusTrade: ${product.title}`)}&body=${encodeURIComponent(`Hi, I am interested in your listing: ${product.title} listed at Ksh ${product.price} on CampusTrade.`)}`
    : `mailto:?subject=${encodeURIComponent(`CampusTrade: ${product.title}`)}&body=${encodeURIComponent(`Hi, I am interested in your listing: ${product.title} listed at Ksh ${product.price} on CampusTrade.`)}`;

  return (
    <div className="container py-5">
      <button
        type="button"
        onClick={() => navigate('/products')}
        className="btn p-0 mb-4 text-decoration-none d-inline-flex align-items-center gap-2"
        style={{
          color: 'var(--text-secondary)',
          fontSize: '0.9rem',
          fontWeight: '500',
          background: 'none',
          border: 'none',
          cursor: 'pointer',
          transition: 'color 0.2s ease',
        }}
        onMouseEnter={(e) => (e.currentTarget.style.color = 'var(--text-primary)')}
        onMouseLeave={(e) => (e.currentTarget.style.color = 'var(--text-secondary)')}
      >
        <i className="bi bi-arrow-left"></i>
        <span>Back to Marketplace</span>
      </button>

      <div className="row g-4 align-items-start">
        {/* Left Column: Photo Gallery + Details */}
        <div className="col-lg-8">
          <div
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              padding: '32px',
            }}
          >
            {/* Image Gallery */}
            <div className="mb-4">
              <div
                style={{
                  height: '380px',
                  backgroundColor: 'var(--surface-muted)',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  overflow: 'hidden',
                }}
              >
                {activeImage ? (
                  <img
                    src={activeImage}
                    alt={`${product.title} photo ${activeImgIndex + 1}`}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                  />
                ) : (
                  <div
                    className="w-100 h-100 d-flex flex-column align-items-center justify-content-center"
                    style={{ color: '#94a3b8' }}
                  >
                    <i className="bi bi-image" style={{ fontSize: '3rem' }}></i>
                    <span className="mt-2">No photos uploaded for this item</span>
                  </div>
                )}
              </div>

              {images.length > 1 && (
                <div className="d-flex flex-wrap gap-2 mt-3">
                  {images.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImgIndex(idx)}
                      style={{
                        width: '72px',
                        height: '72px',
                        padding: 0,
                        borderRadius: '6px',
                        overflow: 'hidden',
                        border: idx === activeImgIndex ? '2px solid var(--accent-lime)' : '1px solid var(--border-color)',
                        cursor: 'pointer',
                        background: 'var(--card-bg)',
                      }}
                    >
                      <img
                        src={img.image}
                        alt={`Thumbnail ${idx + 1}`}
                        style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
              <span
                style={{
                  fontSize: '0.78rem',
                  fontWeight: '700',
                  letterSpacing: '1px',
                  textTransform: 'uppercase',
                  color: 'var(--accent-lime)',
                }}
              >
                {getCategoryLabel(product.category)}
              </span>
              <span
                style={{
                  fontSize: '0.78rem',
                  color: 'var(--text-secondary)',
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border-color)',
                  padding: '3px 10px',
                  borderRadius: '4px',
                }}
              >
                Condition: {getConditionLabel(product.condition)}
              </span>
            </div>

            <h1
              style={{
                fontSize: '2.2rem',
                fontWeight: '800',
                color: 'var(--text-primary)',
                marginBottom: '8px',
                letterSpacing: '-0.5px',
                lineHeight: '1.2',
              }}
            >
              {product.title}
            </h1>

            <div
              style={{
                fontSize: '2rem',
                fontWeight: '800',
                color: 'var(--accent-lime)',
                marginBottom: '28px',
                letterSpacing: '-0.5px',
              }}
            >
              Ksh {product.price}
            </div>

            <div
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.78rem',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '1.5px',
                marginBottom: '10px',
              }}
            >
              ITEM DESCRIPTION
            </div>

            <p
              style={{
                color: 'var(--text-primary)',
                fontSize: '1.05rem',
                lineHeight: '1.65',
                marginBottom: '32px',
              }}
            >
              {product.description || 'No description provided.'}
            </p>

            <div
              style={{
                background: 'rgba(22, 163, 74, 0.06)',
                border: '1px solid rgba(22, 163, 74, 0.25)',
                borderRadius: '8px',
                padding: '18px 22px',
              }}
            >
              <div
                style={{
                  color: 'var(--accent-lime)',
                  fontWeight: '700',
                  fontSize: '0.95rem',
                  marginBottom: '6px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <i className="bi bi-shield-check"></i>
                <span>Safe Campus Trading Reminder</span>
              </div>
              <p
                style={{
                  color: 'var(--text-secondary)',
                  fontSize: '0.88rem',
                  lineHeight: '1.55',
                  marginBottom: 0,
                }}
              >
                Always meet your fellow student in public campus areas (library entrance, cafeteria,
                or school gates). Inspect and test the item thoroughly before handing over cash or
                sending M-Pesa.
              </p>
            </div>
          </div>
        </div>

        {/* Right Column: Seller Info & Manage Actions */}
        <div className="col-lg-4">
          <div
            style={{
              background: 'var(--card-bg)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
              padding: '32px',
            }}
          >
            <h2
              style={{
                fontSize: '1.55rem',
                fontWeight: '800',
                color: 'var(--text-primary)',
                marginBottom: '14px',
                letterSpacing: '-0.3px',
              }}
            >
              Seller Information
            </h2>

            <div style={{ borderBottom: '1px solid var(--border-color)', marginBottom: '22px' }}></div>

            <div
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.75rem',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '1.5px',
                marginBottom: '6px',
              }}
            >
              STUDENT USERNAME
            </div>

            <div
              style={{
                color: 'var(--text-primary)',
                fontSize: '1.65rem',
                fontWeight: '800',
                marginBottom: '22px',
              }}
            >
              @{product.seller}
            </div>

            <div
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.75rem',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '1.5px',
                marginBottom: '6px',
              }}
            >
              LISTED ON
            </div>

            <div
              style={{
                color: 'var(--text-secondary)',
                fontSize: '1.1rem',
                fontWeight: '500',
                marginBottom: '28px',
              }}
            >
              {formatDate(product.created_at)}
            </div>

            {!product.is_sold && (
              <button
                type="button"
                disabled={addingToCart}
                onClick={handleAddToCart}
                className="btn-outline-custom w-100 justify-content-center d-flex align-items-center gap-2 py-3 mb-3"
                style={{
                  borderColor: inCart ? 'var(--accent-lime)' : undefined,
                  color: inCart ? 'var(--accent-lime)' : undefined,
                  background: inCart ? 'rgba(22, 163, 74, 0.06)' : undefined,
                }}
              >
                <i className={`bi ${inCart ? 'bi-bag-check-fill' : 'bi-bag-plus'}`}></i>
                {addingToCart
                  ? 'Adding...'
                  : inCart
                    ? 'In Your Cart — View Cart'
                    : 'Add to Campus Cart'}
              </button>
            )}

            {canManage ? (
              <div className="d-flex flex-column gap-2">
                <div
                  className="p-3 rounded mb-1"
                  style={{
                    background: product.is_sold ? 'var(--surface-muted)' : 'var(--soft-green-bg)',
                    border: `1px solid ${product.is_sold ? 'var(--border-color)' : 'var(--soft-green-border)'}`,
                  }}
                >
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <span className="small fw-bold text-uppercase" style={{ color: 'var(--text-secondary)', letterSpacing: '0.6px' }}>
                      Listing Status
                    </span>
                    <span
                      className="badge"
                      style={{
                        backgroundColor: product.is_sold ? 'var(--surface-muted)' : 'var(--soft-green-bg)',
                        border: `1px solid ${product.is_sold ? 'var(--border-color)' : 'var(--soft-green-border)'}`,
                        color: product.is_sold ? 'var(--text-secondary)' : 'var(--soft-green-text)',
                      }}
                    >
                      {product.is_sold ? 'Sold' : 'Active'}
                    </span>
                  </div>
                  <p className="small mb-2" style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
                    {product.is_sold
                      ? 'This item is marked as Sold and hidden from buyers on the Marketplace.'
                      : 'Once you meet the buyer and settle in person, mark this item as sold so buyers know it is taken.'}
                  </p>
                  <button
                    type="button"
                    disabled={togglingSold}
                    onClick={handleToggleSold}
                    className={product.is_sold ? 'btn btn-outline-success btn-sm w-100 fw-semibold' : 'btn btn-success btn-sm w-100 fw-semibold'}
                  >
                    <i className={`bi ${product.is_sold ? 'bi-arrow-counterclockwise' : 'bi-check2-circle'} me-1`}></i>
                    {togglingSold
                      ? 'Updating...'
                      : product.is_sold
                        ? 'Mark as Available Again'
                        : 'Mark as Sold'}
                  </button>
                </div>

                <Link
                  to={`/products/${product.id}/edit`}
                  className="btn-lime w-100 justify-content-center py-3"
                >
                  <i className="bi bi-pencil-square me-1"></i> Edit Listing
                </Link>

                {!confirmDelete ? (
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(true)}
                    className="btn btn-outline-danger w-100 py-2 fw-semibold"
                  >
                    <i className="bi bi-trash me-2"></i>Delete Listing
                  </button>
                ) : (
                  <div
                    className="p-3 rounded mt-1"
                    style={{
                      background: 'rgba(239, 68, 68, 0.1)',
                      border: '1px solid rgba(239, 68, 68, 0.35)',
                    }}
                  >
                    <p className="small fw-semibold mb-2 text-danger">
                      Delete this listing permanently?
                    </p>
                    {deleteError && <p className="small text-danger mb-2">{deleteError}</p>}
                    <div className="d-flex gap-2">
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={handleDelete}
                        className="btn btn-danger btn-sm flex-grow-1"
                      >
                        {deleting ? 'Deleting...' : 'Confirm Delete'}
                      </button>
                      <button
                        type="button"
                        disabled={deleting}
                        onClick={() => setConfirmDelete(false)}
                        className="btn btn-outline-secondary btn-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : product.is_sold ? (
              <div
                className="p-3 rounded text-center"
                style={{
                  background: 'var(--surface-muted)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <span
                  className="badge mb-2"
                  style={{
                    backgroundColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  Sold Out
                </span>
                <p className="small mb-0" style={{ color: 'var(--text-secondary)' }}>
                  This item has been sold and is no longer available on campus.
                </p>
              </div>
            ) : (
              <a
                href={mailtoHref}
                className="btn-lime w-100 justify-content-center py-3"
              >
                <i className="bi bi-envelope me-1"></i> Email Seller
              </a>
            )}

            <p
              style={{
                color: 'var(--text-secondary)',
                fontSize: '0.85rem',
                textAlign: 'center',
                marginTop: '16px',
                marginBottom: 0,
              }}
            >
              Verified student trading on CampusTrade
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
