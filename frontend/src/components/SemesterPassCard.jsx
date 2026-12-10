import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { mpesaService } from '../services/api';

export default function SemesterPassCard({ quota, onPassActivated }) {
  const [phone, setPhone] = useState('');
  const [phase, setPhase] = useState('idle'); // idle | sending | waiting | paid | failed
  const [message, setMessage] = useState('');
  const [receipt, setReceipt] = useState('');
  const [checkoutId, setCheckoutId] = useState(null);

  useEffect(() => {
    if (phase !== 'waiting' || !checkoutId) return;

    let attempts = 0;
    const interval = setInterval(async () => {
      attempts += 1;
      try {
        const res = await mpesaService.checkStatus(checkoutId);
        if (res.status === 'PAID') {
          setPhase('paid');
          setReceipt(res.mpesa_receipt_number || 'CONFIRMED');
          setMessage('Semester Pass activated! Unlimited listings unlocked for 4 months.');
          clearInterval(interval);
        } else if (res.status === 'FAILED') {
          setPhase('failed');
          setMessage(res.result_desc || 'M-Pesa payment was cancelled or failed.');
          clearInterval(interval);
        } else if (attempts >= 25) {
          setPhase('failed');
          setMessage('Timed out waiting for M-Pesa PIN entry. Please retry.');
          clearInterval(interval);
        }
      } catch {
        // Keep polling through temporary network blips
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [phase, checkoutId]);

  const handleActivate = async (e) => {
    e.preventDefault();
    if (!phone.trim()) return;

    setPhase('sending');
    setMessage('');
    setReceipt('');

    try {
      const res = await mpesaService.buySemesterPass(phone.trim());
      setCheckoutId(res.checkout_request_id);
      setPhase('waiting');
      setMessage(
        res.customer_message || 'Check your phone and enter your M-Pesa PIN to pay Ksh 150.'
      );
    } catch (err) {
      setPhase('failed');
      setMessage(
        err.response?.data?.error || 'Could not send M-Pesa prompt. Please check your phone number.'
      );
    }
  };

  return (
    <div className="container py-5">
      <div className="auth-container" style={{ maxWidth: '580px' }}>
        <div className="d-flex align-items-center justify-content-between mb-3">
          <span
            className="badge rounded-pill px-3 py-2 fw-semibold"
            style={{ backgroundColor: '#fef3c7', color: '#92400e', fontSize: '0.78rem' }}
          >
            <i className="bi bi-lock-fill me-1"></i>
            Free Tier Limit Reached ({quota?.listings_used ?? 2} / {quota?.free_limit ?? 2} used)
          </span>
          <span className="small fw-semibold" style={{ color: 'var(--text-secondary)' }}>
            1 Semester = 4 Months
          </span>
        </div>

        <h1 style={{ fontSize: '1.85rem', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.5px' }}>
          Activate Your Semester Pass<span style={{ color: 'var(--accent-lime)' }}>.</span>
        </h1>
        <p className="mb-4" style={{ color: 'var(--text-secondary)', fontSize: '0.94rem', lineHeight: '1.55' }}>
          Every student gets <strong>{quota?.free_limit ?? 2} free listings</strong> on the Free Plan. Unlock unlimited
          listings for the entire 4-month semester with a one-time platform fee of{' '}
          <strong>Ksh 150</strong>.
        </p>

        {/* Offer Summary Box */}
        <div
          className="p-3 rounded-3 mb-4"
          style={{
            background: 'var(--soft-green-bg)',
            border: '1px solid var(--soft-green-border)',
          }}
        >
          <div
            className="d-flex justify-content-between align-items-center pb-2 mb-2"
            style={{ borderBottom: '1px solid var(--soft-green-border)' }}
          >
            <div>
              <div className="fw-bold" style={{ color: 'var(--text-primary)' }}>CampusTrade Semester Pass</div>
              <div className="small" style={{ color: 'var(--soft-green-text)' }}>Valid for 120 days (4 months)</div>
            </div>
            <div className="text-end">
              <div className="h4 fw-bolder mb-0" style={{ color: 'var(--accent-lime)' }}>Ksh 150</div>
              <div className="small" style={{ color: 'var(--soft-green-text)', fontSize: '0.74rem' }}>per semester</div>
            </div>
          </div>

          <ul className="list-unstyled mb-0 small d-flex flex-column gap-1" style={{ color: 'var(--soft-green-text)' }}>
            <li>
              <i className="bi bi-check2-circle me-2"></i>
              Post unlimited textbooks, electronics, and hostel items for 4 months
            </li>
            <li>
              <i className="bi bi-check2-circle me-2"></i>
              Keep 100% of direct buyer payments when you meet on campus
            </li>
            <li>
              <i className="bi bi-check2-circle me-2"></i>
              Instant automatic unlock as soon as M-Pesa confirms
            </li>
          </ul>
        </div>

        {phase === 'paid' ? (
          <div
            className="p-4 rounded-3 text-center"
            style={{
              background: 'var(--soft-green-bg)',
              border: '1px solid var(--soft-green-border)',
            }}
          >
            <i className="bi bi-check-circle-fill display-5" style={{ color: 'var(--accent-lime)' }}></i>
            <h2 className="h5 fw-bold mt-2 mb-1" style={{ color: 'var(--text-primary)' }}>
              Semester Pass Unlocked!
            </h2>
            <p className="small mb-3" style={{ color: 'var(--soft-green-text)' }}>{message}</p>
            <div
              className="d-inline-block px-3 py-2 rounded font-monospace fw-bold mb-3"
              style={{
                background: 'var(--card-bg)',
                border: '1px dashed var(--accent-lime)',
                color: 'var(--text-primary)',
              }}
            >
              M-Pesa Receipt: {receipt}
            </div>
            <div>
              <button
                type="button"
                className="btn-lime w-100 justify-content-center py-3"
                onClick={() => onPassActivated?.()}
              >
                Continue to Post Item <i className="bi bi-arrow-right ms-1"></i>
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleActivate}>
            {phase === 'waiting' && (
              <div
                className="p-3 rounded-3 mb-3 d-flex align-items-center gap-3"
                style={{
                  background: 'var(--soft-warn-bg)',
                  border: '1px solid var(--soft-warn-border)',
                  color: 'var(--soft-warn-text)',
                }}
              >
                <div className="spinner-border spinner-border-sm flex-shrink-0" role="status"></div>
                <div className="small">
                  <strong>Waiting for M-Pesa PIN...</strong>
                  <div>{message}</div>
                </div>
              </div>
            )}

            {phase === 'failed' && message && (
              <div className="alert alert-danger py-2 px-3 small mb-3">
                <i className="bi bi-exclamation-triangle-fill me-2"></i>
                {message}
              </div>
            )}

            <div className="mb-3">
              <label htmlFor="semester-pass-phone" className="form-label-dark">
                Your Safaricom M-Pesa Number
              </label>
              <input
                id="semester-pass-phone"
                name="phone"
                type="tel"
                inputMode="tel"
                required
                className="form-control-dark"
                placeholder="e.g. 0712345678"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={phase === 'sending' || phase === 'waiting'}
              />
            </div>

            <button
              type="submit"
              disabled={phase === 'sending' || phase === 'waiting'}
              className="btn-lime w-100 justify-content-center py-3"
              style={{ fontSize: '0.92rem', letterSpacing: '0.5px' }}
            >
              {phase === 'sending' ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                  Sending M-Pesa Prompt...
                </>
              ) : phase === 'waiting' ? (
                <>
                  <span className="spinner-border spinner-border-sm me-2" role="status"></span>
                  Waiting for Confirmation...
                </>
              ) : (
                <>
                  <i className="bi bi-phone-vibrate me-1"></i>
                  Pay Ksh 150 via M-Pesa to Unlock
                </>
              )}
            </button>
          </form>
        )}

        <div className="text-center mt-4 pt-3" style={{ borderTop: '1px solid var(--border-color)' }}>
          <Link to="/products" className="small fw-semibold" style={{ color: 'var(--accent-lime)' }}>
            <i className="bi bi-arrow-left me-1"></i> Back to Marketplace
          </Link>
        </div>
      </div>
    </div>
  );
}
