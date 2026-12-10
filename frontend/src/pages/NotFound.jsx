import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="container py-5 text-center my-4">
      <div className="display-2 fw-bolder mb-2" style={{ color: 'var(--accent-lime)' }}>
        404
      </div>
      <h1 className="h3 fw-bold mb-2" style={{ color: 'var(--text-primary)' }}>
        Page Not Found
      </h1>
      <p className="mb-4 mx-auto" style={{ color: 'var(--text-secondary)', maxWidth: '420px' }}>
        That page does not exist or may have moved. Head back to browse active student listings on campus.
      </p>
      <div className="d-flex justify-content-center gap-3 flex-wrap">
        <Link to="/products" className="btn-lime">
          <i className="bi bi-grid me-1"></i> Browse Marketplace
        </Link>
        <Link to="/" className="btn-outline-custom">
          Go Home
        </Link>
      </div>
    </div>
  );
}
