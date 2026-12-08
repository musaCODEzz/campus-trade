import { Link } from 'react-router-dom';

export default function Footer() {
  return (
    <footer className="ct-footer mt-auto">
      <div className="container">
        <div className="row g-4 pb-4">
          <div className="col-md-5">
            <h5 className="fw-bold mb-2" style={{ color: 'var(--text-primary)' }}>
              CampusTrade<span style={{ color: 'var(--accent-lime)' }}>.</span>
            </h5>
            <p className="mb-2" style={{ maxWidth: '340px', lineHeight: '1.6' }}>
              A student-to-student marketplace for textbooks, electronics, and hostel essentials
              built for safe, on-campus trading.
            </p>
            <p className="mb-0 small">
              <i className="bi bi-geo-alt me-1" style={{ color: 'var(--accent-lime)' }}></i>
              Nairobi, Kenya
            </p>
          </div>

          <div className="col-6 col-md-3">
            <h6 className="fw-bold mb-3" style={{ color: 'var(--text-primary)' }}>
              Quick Links
            </h6>
            <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
              <li><Link to="/products">Marketplace</Link></li>
              <li><Link to="/products/add">Post an Item</Link></li>
              <li><Link to="/about">About Us</Link></li>
              <li><Link to="/contact">Contact</Link></li>
            </ul>
          </div>

          <div className="col-6 col-md-4">
            <h6 className="fw-bold mb-3" style={{ color: 'var(--text-primary)' }}>
              Support &amp; Safety
            </h6>
            <ul className="list-unstyled d-flex flex-column gap-2 mb-0">
              <li>
                <i className="bi bi-envelope me-2"></i>
                support@campustrade.ke
              </li>
              <li>
                <i className="bi bi-shield-check me-2" style={{ color: 'var(--accent-lime)' }}></i>
                Meet in public campus spots
              </li>
              <li>
                <i className="bi bi-phone me-2"></i>
                M-Pesa Integration Ready
              </li>
            </ul>
          </div>
        </div>

        <div
          className="pt-3 d-flex flex-column flex-sm-row justify-content-between align-items-center gap-2 small"
          style={{ borderTop: '1px solid var(--border-color)' }}
        >
          <p className="mb-0">&copy; 2026 CampusTrade. All rights reserved.</p>
          <p className="mb-0">Built by Musa Maxwel</p>
        </div>
      </div>
    </footer>
  );
}
