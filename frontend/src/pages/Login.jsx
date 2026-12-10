import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PasswordInput from '../components/PasswordInput';
import { authService } from '../services/api';

export default function Login({ setUser }) {
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const userData = await authService.login(username, password);
      setUser(userData);
      navigate('/products');
    } catch (err) {
      if (err.response && err.response.status === 401) {
        setError('Invalid username or password. Please try again.');
      } else {
        setError('Unable to reach the server right now. Please try again in a moment.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="container py-5">
      <div className="auth-container">
        <div className="text-center mb-4">
          <h1 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.5px' }}>
            Welcome Back<span style={{ color: 'var(--accent-lime)' }}>.</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '6px' }}>
            Sign in to manage listings and connect with campus buyers.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="alert alert-danger py-2 px-3 mb-4"
            style={{ fontSize: '0.88rem', borderRadius: '6px' }}
          >
            <i className="bi bi-exclamation-triangle-fill me-2"></i>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label htmlFor="login-username" className="form-label-dark">Username</label>
            <input
              id="login-username"
              name="username"
              type="text"
              required
              className="form-control-dark"
              placeholder="e.g. musa1"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>

          <div className="mb-2">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <label htmlFor="login-password" className="form-label-dark mb-0">Password</label>
              <Link
                to="/forgot-password"
                className="small fw-semibold"
                style={{ color: 'var(--accent-lime)', fontSize: '0.8rem' }}
              >
                Forgot password?
              </Link>
            </div>
            <PasswordInput
              id="login-password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              autoComplete="current-password"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-lime w-100 justify-content-center py-3 mt-3"
            style={{ fontSize: '0.9rem', letterSpacing: '1px' }}
          >
            {loading ? (
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
            ) : null}
            {loading ? 'LOGGING IN...' : <>LOG IN <i className="bi bi-arrow-right ms-1"></i></>}
          </button>
        </form>

        <div className="text-center mt-4 pt-3" style={{ borderTop: '1px solid var(--border-color)' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 0 }}>
            Don&apos;t have an account yet?{' '}
            <Link
              to="/register"
              style={{ color: 'var(--accent-lime)', fontWeight: '700', textDecoration: 'none' }}
            >
              Register here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
