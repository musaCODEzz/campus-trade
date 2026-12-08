import { useState, useEffect, useRef } from 'react';
import { mpesaService } from '../services/api';

export default function MpesaPromptBox({ product, onPaymentSuccess }) {
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [checkoutId, setCheckoutId] = useState(null);
  const [paymentStatus, setPaymentStatus] = useState('IDLE'); // IDLE | PENDING | PAID | FAILED
  const [statusMessage, setStatusMessage] = useState('');
  const [receipt, setReceipt] = useState(null);
  const onPaymentSuccessRef = useRef(onPaymentSuccess);

  useEffect(() => {
    onPaymentSuccessRef.current = onPaymentSuccess;
  }, [onPaymentSuccess]);

  // Poll Django every 3 seconds while waiting for Safaricom callback
  useEffect(() => {
    if (!checkoutId || paymentStatus !== 'PENDING') return;

    const timerId = setInterval(async () => {
      try {
        const data = await mpesaService.checkStatus(checkoutId);
        if (data.status === 'PAID') {
          setPaymentStatus('PAID');
          setReceipt(data.mpesa_receipt_number);
          setStatusMessage(data.result_desc || 'Payment confirmed.');
          onPaymentSuccessRef.current?.();
        } else if (data.status === 'FAILED') {
          setPaymentStatus('FAILED');
          setStatusMessage(data.result_desc || 'Payment was cancelled or failed.');
        }
      } catch {
        // Keep polling quietly on temporary network blips
      }
    }, 3000);

    return () => clearInterval(timerId);
  }, [checkoutId, paymentStatus]);

  const handleSendPrompt = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage('');
    setReceipt(null);

    try {
      const res = await mpesaService.sendStkPush(product.id, phone);
      setCheckoutId(res.checkout_request_id);
      setPaymentStatus('PENDING');
      setStatusMessage(res.customer_message);
    } catch (err) {
      setPaymentStatus('FAILED');
      setStatusMessage(
        err.response?.data?.error || 'Could not send M-Pesa prompt. Check Django & .env keys.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (paymentStatus === 'PAID') {
    return (
      <div
        className="p-3 rounded mb-3"
        style={{ background: 'rgba(22, 163, 74, 0.1)', border: '1px solid rgba(22, 163, 74, 0.35)' }}
      >
        <div className="fw-bold d-flex align-items-center gap-2 mb-1" style={{ color: 'var(--accent-lime)' }}>
          <i className="bi bi-check-circle-fill"></i>
          <span>M-Pesa Payment Confirmed!</span>
        </div>
        <div className="small" style={{ color: 'var(--text-primary)' }}>
          Amount: <strong>Ksh {product.price}</strong>
        </div>
        {receipt && (
          <div className="small" style={{ color: 'var(--text-primary)' }}>
            Receipt: <strong>{receipt}</strong>
          </div>
        )}
      </div>
    );
  }

  if (product.is_sold) {
    return (
      <div
        className="p-3 rounded mb-3 text-center fw-semibold small"
        style={{ background: '#f1f5f9', border: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}
      >
        <i className="bi bi-check2-circle me-1" style={{ color: 'var(--accent-lime)' }}></i>
        This item is marked as Sold.
      </div>
    );
  }

  return (
    <div
      className="p-3 rounded mb-3"
      style={{ background: '#f8fafc', border: '1px solid var(--border-color)' }}
    >
      <div className="fw-bold small mb-1 d-flex align-items-center gap-2" style={{ color: 'var(--text-primary)' }}>
        <i className="bi bi-phone-vibrate" style={{ color: 'var(--accent-lime)' }}></i>
        <span>Collect M-Pesa Payment (In Person)</span>
      </div>
      <p className="small mb-3" style={{ color: 'var(--text-secondary)', fontSize: '0.82rem' }}>
        Once the buyer confirms the item, enter their Safaricom number to pop an STK PIN prompt for{' '}
        <strong>Ksh {product.price}</strong>.
      </p>

      {statusMessage && (
        <div
          className={`alert py-2 px-3 small mb-3 ${
            paymentStatus === 'FAILED' ? 'alert-danger' : 'alert-success'
          }`}
        >
          {paymentStatus === 'PENDING' && (
            <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
          )}
          {statusMessage}
        </div>
      )}

      <form onSubmit={handleSendPrompt}>
        <label htmlFor="buyer-mpesa-phone" className="form-label-dark">
          Buyer M-Pesa Phone
        </label>
        <input
          id="buyer-mpesa-phone"
          type="tel"
          inputMode="tel"
          required
          className="form-control-dark mb-2"
          placeholder="e.g. 0712345678"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          disabled={submitting || paymentStatus === 'PENDING'}
        />
        <button
          type="submit"
          disabled={submitting || paymentStatus === 'PENDING'}
          className="btn-lime w-100 justify-content-center py-2"
        >
          {submitting
            ? 'Sending STK Push...'
            : paymentStatus === 'PENDING'
            ? 'Waiting for Buyer PIN...'
            : 'Send M-Pesa Prompt'}
        </button>
      </form>
    </div>
  );
}