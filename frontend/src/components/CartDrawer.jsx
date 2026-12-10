import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/useCart';

export default function CartDrawer({ user }) {
  const {
    items,
    count,
    total,
    drawerOpen,
    closeDrawer,
    removeFromCart,
    clearCart,
  } = useCart();

  const dialogRef = useRef(null);
  const sheetRef = useRef(null);
  const pressedOutsideRef = useRef(false);
  const [busyId, setBusyId] = useState(null);

  // Open / close native modal <dialog> cleanly (browser handles inert, focus, Esc)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (drawerOpen && !dialog.open) {
      dialog.showModal();
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  const handleClose = () => {
    closeDrawer();
  };

  const handlePointerDown = (e) => {
    if (!sheetRef.current) return;
    const rect = sheetRef.current.getBoundingClientRect();
    pressedOutsideRef.current =
      e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
  };

  const handlePointerUp = (e) => {
    if (!pressedOutsideRef.current || !sheetRef.current) return;
    const rect = sheetRef.current.getBoundingClientRect();
    const stillOutside =
      e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom;
    pressedOutsideRef.current = false;
    if (stillOutside) {
      handleClose();
    }
  };

  const handleRemove = async (productId) => {
    setBusyId(productId);
    try {
      await removeFromCart(productId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="ct-cart-dialog"
      aria-labelledby="cart-drawer-heading"
      onCancel={(e) => {
        e.preventDefault();
        handleClose();
      }}
      onPointerDown={handlePointerDown}
      onPointerUp={handlePointerUp}
    >
      <div ref={sheetRef} className="ct-cart-sheet">
        {/* Header */}
        <div className="ct-cart-header">
          <div className="d-flex align-items-center gap-2">
            <span className="ct-cart-icon-pill">
              <i className="bi bi-bag-check-fill"></i>
            </span>
            <div>
              <h1 id="cart-drawer-heading" className="h5 fw-bold mb-0" style={{ color: 'var(--text-primary)' }}>
                Your Campus Cart
              </h1>
              <span className="small" style={{ color: 'var(--text-secondary)' }}>
                {count} {count === 1 ? 'item' : 'items'} saved
              </span>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm btn-outline-secondary rounded-circle"
            style={{ width: '34px', height: '34px' }}
            aria-label="Close cart drawer"
            autoFocus
            onClick={handleClose}
          >
            <i className="bi bi-x-lg"></i>
          </button>
        </div>

        {/* Body */}
        <div className="ct-cart-body">
          {!user ? (
            <div className="text-center py-5">
              <i className="bi bi-lock display-5 text-secondary"></i>
              <p className="fw-semibold mt-3 mb-1">Log in to use your Campus Cart</p>
              <p className="small text-secondary mb-4">
                Save campus listings as you browse so you can compare budgets and contact sellers directly.
              </p>
              <Link to="/login" className="btn-lime" onClick={handleClose}>
                Log In Now
              </Link>
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-5">
              <i className="bi bi-cart3 display-4" style={{ color: '#cbd5e1' }}></i>
              <p className="fw-semibold mt-3 mb-1" style={{ color: 'var(--text-primary)' }}>
                Your cart is empty
              </p>
              <p className="small text-secondary mb-4">
                Save textbooks, electronics, or hostel gear from the Marketplace or ask CampusBot to shortlist items for you.
              </p>
              <Link to="/products" className="btn-lime" onClick={handleClose}>
                Browse Marketplace
              </Link>
            </div>
          ) : (
            <>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="small fw-semibold text-uppercase text-secondary" style={{ letterSpacing: '0.6px' }}>
                  Saved Items
                </span>
                <button
                  type="button"
                  onClick={clearCart}
                  className="btn btn-link btn-sm text-danger text-decoration-none p-0"
                >
                  Clear all
                </button>
              </div>

              <div className="d-flex flex-column gap-3">
                {items.map(({ product }) => {
                  const mailtoHref = product.seller_email
                    ? `mailto:${product.seller_email}?subject=${encodeURIComponent(`CampusTrade: ${product.title}`)}`
                    : null;
                  return (
                    <div key={product.id} className="ct-cart-item">
                      {product.images?.[0]?.image ? (
                        <img
                          src={product.images[0].image}
                          alt={product.title}
                          className="ct-cart-thumb"
                        />
                      ) : (
                        <div className="ct-cart-thumb d-flex align-items-center justify-content-center text-secondary">
                          <i className="bi bi-image"></i>
                        </div>
                      )}

                      <div className="flex-grow-1 min-w-0">
                        <Link
                          to={`/products/${product.id}`}
                          onClick={handleClose}
                          className="fw-semibold d-block mb-1"
                          style={{
                            color: 'var(--text-primary)',
                            fontSize: '0.92rem',
                            lineHeight: '1.3',
                            overflowWrap: 'anywhere',
                          }}
                        >
                          {product.title}
                        </Link>
                        <div className="small text-secondary">Seller: @{product.seller}</div>
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mt-1">
                          <span className="fw-bold" style={{ color: 'var(--accent-lime)', fontSize: '0.95rem' }}>
                            Ksh {product.price}
                          </span>
                          {mailtoHref && (
                            <a
                              href={mailtoHref}
                              className="small fw-semibold text-nowrap"
                              style={{ color: 'var(--text-primary)', fontSize: '0.78rem' }}
                            >
                              <i className="bi bi-envelope me-1"></i>Email Seller
                            </a>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={busyId === product.id}
                        onClick={() => handleRemove(product.id)}
                        className="btn btn-sm btn-outline-danger flex-shrink-0"
                        aria-label={`Remove ${product.title} from cart`}
                      >
                        <i className="bi bi-trash"></i>
                      </button>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>

        {/* Footer Meetup Summary */}
        {user && items.length > 0 && (
          <div className="ct-cart-footer">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <span className="fw-semibold text-secondary">Estimated Total ({count} items)</span>
              <span className="h5 fw-bolder mb-0" style={{ color: 'var(--text-primary)' }}>
                Ksh {Number(total).toLocaleString()}
              </span>
            </div>

            <div
              className="p-3 rounded-3 mb-3 small"
              style={{
                background: 'var(--soft-green-bg)',
                border: '1px solid var(--soft-green-border)',
                color: 'var(--soft-green-text)',
              }}
            >
              <i className="bi bi-shield-check me-2"></i>
              <strong>Direct Campus Meetup:</strong> Email each seller, inspect the item in person on campus,
              and pay directly upon pickup with zero buyer fees.
            </div>

            <Link
              to="/products"
              onClick={handleClose}
              className="btn-lime w-100 justify-content-center py-2"
              style={{ textTransform: 'none', letterSpacing: '0' }}
            >
              Continue Browsing Marketplace
            </Link>
          </div>
        )}
      </div>
    </dialog>
  );
}
