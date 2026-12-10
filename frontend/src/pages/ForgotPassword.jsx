import { useState } from 'react';
import { Link } from 'react-router-dom';
import PasswordInput from '../components/PasswordInput';
import { authService } from '../services/api';

export default function ForgotPassword() {
  const [step, setStep] = useState('request'); // request | confirm | done
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState('');
  const [devCode, setDevCode] = useState('');
  const [error, setError] = useState('');

  const handleRequestCode = async (e) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setDevCode('');
    setLoading(true);

    try {
      const res = await authService.requestPasswordReset(email.trim());
      setInfo(res.message);
      if (res.dev_code) {
        setDevCode(res.dev_code);
      }
      setStep('confirm');
    } catch (err) {
      setError(
        err.response?.data?.error || 'Could not request a password reset code right now.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError('');

    if (newPassword !== confirmPassword) {
      setError('New passwords do not match.');
      return;
    }

    if (newPassword.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);
    try {
      const res = await authService.confirmPasswordReset(
        email.trim(),
        code.trim(),
        newPassword
      );
      setInfo(res.message);
      setStep('done');
    } catch (err) {
      setError(err.response?.data?.error || 'Could not reset password. Please check your code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="auth-container" style={{ maxWidth: '480px' }}>
        <div className="text-center mb-4">
          <h1 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.5px' }}>
            Reset Password<span style={{ color: 'var(--accent-lime)' }}>.</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '6px' }}>
            Recover access to your CampusTrade student account using a 6-digit email code.
          </p>
        </div>

        {error && (
          <div role="alert" className="alert alert-danger py-2 px-3 mb-3 small">
            <i className="bi bi-exclamation-triangle-fill me-2"></i>
            {error}
          </div>
        )}

        {info && (
          <div className="alert alert-success py-2 px-3 mb-3 small">
            <i className="bi bi-check-circle-fill me-2"></i>
            {info}
          </div>
        )}

        {devCode && (
          <div className="alert alert-warning py-2 px-3 mb-3 small">
            <strong>Local Dev Mode Code:</strong> <span className="font-monospace">{devCode}</span>
          </div>
        )}

        {step === 'request' && (
          <form onSubmit={handleRequestCode}>
            <div className="mb-3">
              <label htmlFor="reset-email" className="form-label-dark">Registered Student Email</label>
              <input
                id="reset-email"
                name="email"
                type="email"
                required
                className="form-control-dark"
                placeholder="e.g. student@university.ac.ke"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-lime w-100 justify-content-center py-3"
              style={{ fontSize: '0.9rem', letterSpacing: '0.8px' }}
            >
              {loading ? (
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
              ) : null}
              {loading ? 'SENDING CODE...' : 'SEND 6-DIGIT RESET CODE'}
            </button>
          </form>
        )}

        {step === 'confirm' && (
          <form onSubmit={handleConfirmReset}>
            <div className="mb-3">
              <label htmlFor="reset-code" className="form-label-dark">6-Digit Reset Code</label>
              <input
                id="reset-code"
                name="code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="\d{6}"
                maxLength={6}
                required
                className="form-control-dark font-monospace"
                placeholder="e.g. 482910"
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
            </div>

            <div className="mb-3">
              <label htmlFor="reset-new-pw" className="form-label-dark">New Password</label>
              <PasswordInput
                id="reset-new-pw"
                name="newPassword"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min. 6 characters"
                autoComplete="new-password"
                minLength={6}
              />
            </div>

            <div className="mb-4">
              <label htmlFor="reset-confirm-pw" className="form-label-dark">Confirm New Password</label>
              <PasswordInput
                id="reset-confirm-pw"
                name="confirmPassword"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                autoComplete="new-password"
                minLength={6}
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="btn-lime w-100 justify-content-center py-3 mb-2"
              style={{ fontSize: '0.9rem', letterSpacing: '0.8px' }}
            >
              {loading ? 'UPDATING PASSWORD...' : 'RESET PASSWORD'}
            </button>

            <button
              type="button"
              className="btn btn-link btn-sm w-100 text-decoration-none"
              style={{ color: 'var(--text-secondary)' }}
              onClick={() => {
                setStep('request');
                setError('');
              }}
            >
              Use a different email or resend code
            </button>
          </form>
        )}

        {step === 'done' && (
          <div className="text-center pt-2">
            <Link to="/login" className="btn-lime w-100 justify-content-center py-3">
              Proceed to Login <i className="bi bi-arrow-right ms-1"></i>
            </Link>
          </div>
        )}

        <div
          className="mt-4 p-3 rounded-3 small"
          style={{
            background: 'var(--surface-muted)',
            border: '1px solid var(--border-color)',
            color: 'var(--text-secondary)',
            fontSize: '0.8rem',
          }}
        >
          <i className="bi bi-shield-lock me-1" style={{ color: 'var(--accent-lime)' }}></i>
          For platform security, staff and admin accounts cannot be reset through this public form.
        </div>

        <div className="text-center mt-3">
          <Link to="/login" className="small fw-semibold" style={{ color: 'var(--accent-lime)' }}>
            <i className="bi bi-arrow-left me-1"></i> Back to Login
          </Link>
        </div>
      </div>
    </div>
  );
}
