import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import PasswordInput from '../components/PasswordInput';
import { authService } from '../services/api';

export default function Register({ setUser }) {
  const navigate = useNavigate();

  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (password !== confirmPassword) {
      setError('Passwords do not match. Please re-enter.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setLoading(true);

    try {
      await authService.register(username.trim(), email.trim(), password);
      const userData = await authService.login(username.trim(), password);
      setUser(userData);
      navigate('/products');
    } catch (err) {
      const data = err.response?.data;
      if (data && typeof data === 'object' && !Array.isArray(data)) {
        if (data.username) {
          setError(`Username: ${data.username[0]}`);
        } else if (data.email) {
          setError(`Email: ${data.email[0]}`);
        } else if (data.password) {
          setError(`Password: ${data.password[0]}`);
        } else {
          setError('Registration failed. Please check your details.');
        }
      } else {
        setError('Unable to reach the server right now. Please try again shortly.');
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
            Create Account<span style={{ color: 'var(--accent-lime)' }}>.</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '6px' }}>
            Join fellow students trading safely on campus — first 2 listings free.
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
            <label htmlFor="reg-username" className="form-label-dark">Student Username</label>
            <input
              id="reg-username"
              name="username"
              type="text"
              required
              className="form-control-dark"
              placeholder="e.g. musa_dev"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              autoComplete="username"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </div>

          <div className="mb-3">
            <label htmlFor="reg-email" className="form-label-dark">Campus / Personal Email</label>
            <input
              id="reg-email"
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

          <div className="mb-3">
            <label htmlFor="reg-password" className="form-label-dark">Password</label>
            <PasswordInput
              id="reg-password"
              name="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min. 6 characters"
              autoComplete="new-password"
              minLength={6}
            />
          </div>

          <div className="mb-4">
            <label htmlFor="reg-confirm-password" className="form-label-dark">Confirm Password</label>
            <PasswordInput
              id="reg-confirm-password"
              name="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-type your password"
              autoComplete="new-password"
              minLength={6}
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-lime w-100 justify-content-center py-3"
            style={{ fontSize: '0.9rem', letterSpacing: '1px' }}
          >
            {loading ? (
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
            ) : null}
            {loading ? 'CREATING ACCOUNT...' : <>REGISTER ACCOUNT <i className="bi bi-arrow-right ms-1"></i></>}
          </button>
        </form>

        <div className="text-center mt-4 pt-3" style={{ borderTop: '1px solid var(--border-color)' }}>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginBottom: 0 }}>
            Already have an account?{' '}
            <Link
              to="/login"
              style={{ color: 'var(--accent-lime)', fontWeight: '700', textDecoration: 'none' }}
            >
              Login here
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
