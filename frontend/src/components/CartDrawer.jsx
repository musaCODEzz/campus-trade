import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { cartService, mpesaService } from '../services/api';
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
    refreshCart,
  } = useCart();

  const dialogRef = useRef(null);
  const sheetRef = useRef(null);
  const pressedOutsideRef = useRef(false);

  const [phone, setPhone] = useState('');
  const [status, setStatus] = useState('idle'); // idle | sending | waiting | paid | failed
  const [message, setMessage] = useState('');
  const [receipt, setReceipt] = useState('');
  const [checkoutId, setCheckoutId] = useState(null);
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

  // Poll M-Pesa transaction status every 3s while waiting for PIN entry
  useEffect(() => {
    if (status !== 'waiting' || !checkoutId) return;

    let attempts = 0;
    const interval = setInterval(async () => {
      attempts += 1;
      try {
        const res = await mpesaService.checkStatus(checkoutId);
        if (res.status === 'PAID') {
          setStatus('paid');
          setReceipt(res.mpesa_receipt_number || 'CONFIRMED');
          setMessage('M-Pesa payment verified! Your order items are now locked as sold.');
          clearInterval(interval);
          refreshCart();
        } else if (res.status === 'FAILED') {
          setStatus('failed');
          setMessage(res.result_desc || 'Payment was cancelled or did not complete.');
          clearInterval(interval);
        } else if (attempts >= 25) {
          setStatus('failed');
          setMessage('Timed out waiting for M-Pesa confirmation. You can retry anytime.');
          clearInterval(interval);
        }
      } catch {
        // Keep polling through temporary network hiccups
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [status, checkoutId, refreshCart]);

  const handleClose = () => {
    if (status === 'paid' || status === 'failed') {
      setStatus('idle');
      setMessage('');
      setReceipt('');
      setCheckoutId(null);
    }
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

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (!phone.trim()) return;

    setStatus('sending');
    setMessage('');
    setReceipt('');

    try {
      const res = await cartService.checkout(phone.trim(), 'CART');
      setCheckoutId(res.checkout_request_id);
      setStatus('waiting');
      setMessage(
        res.customer_message || 'STK Push sent! Enter your M-Pesa PIN on your phone to complete.'
      );
    } catch (err) {
      setStatus('failed');
      setMessage(
        err.response?.data?.error || 'Could not initiate M-Pesa checkout. Please check the phone number.'
      );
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
                {count} {count === 1 ? 'item' : 'items'} reserved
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
                Your cart syncs securely to PostgreSQL so you can check out multiple items via M-Pesa.
              </p>
              <Link to="/login" className="btn-lime" onClick={handleClose}>
                Log In Now
              </Link>
            </div>
          ) : status === 'paid' ? (
            <div
              className="p-4 rounded-3 text-center my-3"
              style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}
            >
              <i className="bi bi-check-circle-fill display-4" style={{ color: '#16a34a' }}></i>
              <h2 className="h5 fw-bold mt-3 mb-1" style={{ color: '#14532d' }}>
                Order Paid via M-Pesa!
              </h2>
              <p className="small mb-3" style={{ color: '#166534' }}>
                {message}
              </p>
              <div
                className="d-inline-block px-3 py-2 rounded font-monospace fw-bold mb-3"
                style={{ background: '#ffffff', border: '1px dashed #16a34a', color: '#14532d' }}
              >
                Receipt: {receipt}
              </div>
              <div>
                <button type="button" className="btn-lime" onClick={handleClose}>
                  Continue Browsing
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="text-center py-5">
              <i className="bi bi-cart3 display-4" style={{ color: '#cbd5e1' }}></i>
              <p className="fw-semibold mt-3 mb-1" style={{ color: 'var(--text-primary)' }}>
                Your cart is empty
              </p>
              <p className="small text-secondary mb-4">
                Add textbooks, electronics, or hostel gear from the Marketplace or ask CampusBot to add items for you.
              </p>
              <Link to="/products" className="btn-lime" onClick={handleClose}>
                Browse Marketplace
              </Link>
            </div>
          ) : (
            <>
              <div className="d-flex justify-content-between align-items-center mb-2">
                <span className="small fw-semibold text-uppercase text-secondary" style={{ letterSpacing: '0.6px' }}>
                  Items in Cart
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
                {items.map(({ product }) => (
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
                        className="fw-semibold d-block text-truncate"
                        style={{ color: 'var(--text-primary)', fontSize: '0.92rem' }}
                      >
                        {product.title}
                      </Link>
                      <div className="small text-secondary">Seller: @{product.seller}</div>
                      <div className="fw-bold mt-1" style={{ color: 'var(--accent-lime)', fontSize: '0.95rem' }}>
                        Ksh {product.price}
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={busyId === product.id}
                      onClick={() => handleRemove(product.id)}
                      className="btn btn-sm btn-outline-danger align-self-start"
                      aria-label={`Remove ${product.title} from cart`}
                    >
                      <i className="bi bi-trash"></i>
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Footer Checkout Panel */}
        {user && items.length > 0 && status !== 'paid' && (
          <div className="ct-cart-footer">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <span className="fw-semibold text-secondary">Cart Subtotal</span>
              <span className="h5 fw-bolder mb-0" style={{ color: 'var(--text-primary)' }}>
                Ksh {Number(total).toLocaleString()}
              </span>
            </div>

            {status === 'waiting' && (
              <div
                className="p-3 rounded-3 mb-3 d-flex align-items-center gap-3"
                style={{ background: '#fefce8', border: '1px solid #fde047', color: '#854d0e' }}
              >
                <div className="spinner-border spinner-border-sm flex-shrink-0" role="status"></div>
                <div className="small">
                  <strong>Waiting for M-Pesa PIN...</strong>
                  <div>{message}</div>
                </div>
              </div>
            )}

            {status === 'failed' && message && (
              <div className="alert alert-danger py-2 px-3 small mb-3">
                <i className="bi bi-exclamation-circle me-1"></i>
                {message}
              </div>
            )}

            <form onSubmit={handleCheckout}>
              <label htmlFor="cart-mpesa-phone" className="form-label small fw-bold text-uppercase mb-1">
                Pay Cart via M-Pesa STK Push
              </label>
              <div className="input-group">
                <span className="input-group-text bg-white">
                  <i className="bi bi-phone" style={{ color: 'var(--accent-lime)' }}></i>
                </span>
                <input
                  id="cart-mpesa-phone"
                  type="tel"
                  className="form-control"
                  placeholder="0712345678"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  disabled={status === 'sending' || status === 'waiting'}
                  required
                />
                <button
                  type="submit"
                  className="btn-lime"
                  style={{ borderRadius: '0 6px 6px 0', textTransform: 'none', letterSpacing: '0' }}
                  disabled={status === 'sending' || status === 'waiting'}
                >
                  {status === 'sending'
                    ? 'Sending...'
                    : status === 'waiting'
                      ? 'Pending...'
                      : 'Pay Now'}
                </button>
              </div>
              <div className="form-text mt-1" style={{ fontSize: '0.76rem' }}>
                Sends a single Safaricom M-Pesa prompt for all {count} {count === 1 ? 'item' : 'items'}.
              </div>
            </form>
          </div>
        )}
      </div>
    </dialog>
  );
}
