import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getCategoryLabel, getConditionLabel } from '../constants/productOptions';
import { useCart } from '../context/useCart';

export default function ProductCard({ product }) {
  const navigate = useNavigate();
  const { addToCart, isInCart, openDrawer } = useCart();
  const [adding, setAdding] = useState(false);

  const coverImage = product.images?.[0]?.image;
  const imageCount = product.images?.length || 0;
  const inCart = isInCart(product.id);

  const handleCartClick = async () => {
    if (inCart) {
      openDrawer();
      return;
    }
    setAdding(true);
    const result = await addToCart(product.id);
    setAdding(false);
    if (result.requiresAuth) {
      navigate('/login');
    } else if (result.ok) {
      openDrawer();
    }
  };

  return (
    <div className="dark-card p-0 overflow-hidden">
      {/* Product Cover Image */}
      <div
        className="position-relative"
        style={{
          height: '190px',
          backgroundColor: '#f1f5f9',
          borderBottom: '1px solid var(--border-color)',
        }}
      >
        {coverImage ? (
          <img
            src={coverImage}
            alt={product.title}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div
            className="w-100 h-100 d-flex flex-column align-items-center justify-content-center"
            style={{ color: '#94a3b8' }}
          >
            <i className="bi bi-image" style={{ fontSize: '2.2rem' }}></i>
            <span className="small mt-1">No photo uploaded</span>
          </div>
        )}

        {imageCount > 1 && (
          <span
            style={{
              position: 'absolute',
              bottom: '10px',
              right: '10px',
              background: 'rgba(15, 23, 42, 0.78)',
              color: '#ffffff',
              fontSize: '0.75rem',
              fontWeight: '600',
              padding: '3px 9px',
              borderRadius: '20px',
            }}
          >
            <i className="bi bi-images me-1"></i>
            {imageCount}
          </span>
        )}
      </div>

      {/* Card Body */}
      <div className="p-4 d-flex flex-column justify-content-between flex-grow-1">
        <div>
          <div className="d-flex justify-content-between align-items-center gap-2 mb-3">
            <span
              style={{
                fontSize: '0.75rem',
                textTransform: 'uppercase',
                letterSpacing: '1px',
                color: 'var(--accent-lime)',
                fontWeight: '700',
              }}
            >
              {getCategoryLabel(product.category)}
            </span>
            <span
              style={{
                fontSize: '0.75rem',
                color: 'var(--text-secondary)',
                background: '#f1f5f9',
                padding: '3px 8px',
                borderRadius: '4px',
              }}
            >
              {getConditionLabel(product.condition)}
            </span>
          </div>

          <h3 style={{ fontSize: '1.25rem', fontWeight: '700', color: 'var(--text-primary)', marginBottom: '8px' }}>
            {product.title}
          </h3>

          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: '1.5', marginBottom: '16px', minHeight: '42px' }}>
            {product.description?.length > 85
              ? product.description.substring(0, 85) + '...'
              : product.description || 'No description provided.'}
          </p>
        </div>

        <div
          className="d-flex justify-content-between align-items-center pt-3"
          style={{ borderTop: '1px solid var(--border-color)' }}
        >
          <div>
            <div style={{ fontSize: '1.3rem', fontWeight: '800', color: 'var(--accent-lime)' }}>
              Ksh {product.price}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Seller: {product.seller}
            </div>
          </div>

          <div className="d-flex align-items-center gap-2">
            {!product.is_sold && (
              <button
                type="button"
                disabled={adding}
                onClick={handleCartClick}
                className={inCart ? 'ct-card-cart-btn in-cart' : 'ct-card-cart-btn'}
                title={inCart ? 'In your cart — click to view' : 'Add to Campus Cart'}
                aria-label={inCart ? `View ${product.title} in cart` : `Add ${product.title} to cart`}
              >
                <i className={`bi ${inCart ? 'bi-bag-check-fill' : 'bi-bag-plus'}`}></i>
              </button>
            )}

            <Link
              to={`/products/${product.id}`}
              className="btn-outline-custom"
              style={{ padding: '8px 14px', fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: '700' }}
            >
              VIEW <i className="bi bi-arrow-right ms-1"></i>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
