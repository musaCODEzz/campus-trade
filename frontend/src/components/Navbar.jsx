import { useState, useEffect, useRef } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { authService } from '../services/api';
import { useCart } from '../context/useCart';
import { useTheme } from '../context/useTheme';

export default function Navbar({ user, setUser }) {
  const navigate = useNavigate();
  const { count: cartCount, openDrawer } = useCart();
  const { theme, toggleTheme } = useTheme();
  const [isOpen, setIsOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const userMenuRef = useRef(null);

  const closeMenus = () => {
    setIsOpen(false);
    setUserMenuOpen(false);
  };

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setUserMenuOpen(false);
      }
    };
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  const handleLogout = () => {
    closeMenus();
    authService.logout();
    setUser(null);
    navigate('/');
  };

  return (
    <nav className="navbar navbar-expand-lg ct-navbar sticky-top">
      <div className="container">
        {/* Brand Logo */}
        <Link to="/" className="navbar-brand ct-brand" onClick={closeMenus}>
          CampusTrade<span>.</span>
        </Link>

        {/* Mobile Controls (Theme + Hamburger) */}
        <div className="d-flex d-lg-none align-items-center gap-2">
          <button
            type="button"
            className="ct-theme-toggle"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            aria-pressed={theme === 'dark'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <i className={`bi ${theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} aria-hidden="true"></i>
          </button>
          <button
            className="navbar-toggler border-secondary"
            type="button"
            aria-expanded={isOpen}
            aria-label="Toggle navigation"
            onClick={() => setIsOpen((prev) => !prev)}
          >
            <span className="navbar-toggler-icon"></span>
          </button>
        </div>

        {/* Navigation Links */}
        <div className={`collapse navbar-collapse ${isOpen ? 'show' : ''}`} id="navMenu">
          <ul className="navbar-nav mx-lg-auto mb-2 mb-lg-0 gap-lg-2">
            <li className="nav-item">
              <NavLink to="/products" className="nav-link nav-link-custom" onClick={closeMenus}>
                Marketplace
              </NavLink>
            </li>
            {user && (
              <li className="nav-item">
                <NavLink to="/my-listings" className="nav-link nav-link-custom" onClick={closeMenus}>
                  My Listings
                </NavLink>
              </li>
            )}
            <li className="nav-item">
              <NavLink to="/about" className="nav-link nav-link-custom" onClick={closeMenus}>
                About
              </NavLink>
            </li>
            <li className="nav-item">
              <NavLink to="/contact" className="nav-link nav-link-custom" onClick={closeMenus}>
                Contact
              </NavLink>
            </li>
          </ul>

          {/* Right Action Area */}
          <div className="d-flex flex-column flex-lg-row align-items-lg-center gap-2 gap-lg-3">
            <button
              type="button"
              className="ct-theme-toggle d-none d-lg-inline-flex"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={theme === 'dark'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              <i className={`bi ${theme === 'dark' ? 'bi-sun-fill' : 'bi-moon-stars-fill'}`} aria-hidden="true"></i>
            </button>

            {user ? (
              <>
                <button
                  type="button"
                  className="ct-nav-cart-btn"
                  onClick={() => {
                    closeMenus();
                    openDrawer();
                  }}
                  aria-label={`Open shopping cart (${cartCount} items)`}
                >
                  <i className="bi bi-bag"></i>
                  <span>Cart</span>
                  {cartCount > 0 && <span className="ct-nav-cart-badge">{cartCount}</span>}
                </button>

                <Link
                  to="/products/add"
                  className="btn-lime justify-content-center"
                  style={{ textTransform: 'none', letterSpacing: '0.2px', fontSize: '0.88rem' }}
                  onClick={closeMenus}
                >
                  <i className="bi bi-plus-lg"></i> Post Item
                </Link>

                <div className="position-relative" ref={userMenuRef}>
                  <button
                    type="button"
                    className="nav-user-btn"
                    aria-expanded={userMenuOpen}
                    onClick={() => setUserMenuOpen((prev) => !prev)}
                  >
                    <i className="bi bi-person-circle" style={{ color: 'var(--accent-lime)', fontSize: '1.05rem' }}></i>
                    <span>Hi, {user.username}</span>
                    <i className={`bi bi-chevron-${userMenuOpen ? 'up' : 'down'}`} style={{ fontSize: '0.72rem' }}></i>
                  </button>

                  {userMenuOpen && (
                    <div className="nav-dropdown-menu">
                      <div
                        className="px-3 py-2 mb-1"
                        style={{ borderBottom: '1px solid var(--border-color)' }}
                      >
                        <div className="d-flex align-items-center justify-content-between gap-2">
                          <span className="fw-semibold small" style={{ color: 'var(--text-primary)' }}>
                            @{user.username}
                          </span>
                          {user.is_staff && (
                            <span
                              className="badge"
                              style={{ backgroundColor: '#dcfce7', color: '#166534', fontSize: '0.68rem' }}
                            >
                              Admin
                            </span>
                          )}
                        </div>
                        {user.email && (
                          <div className="small text-truncate" style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>
                            {user.email}
                          </div>
                        )}
                      </div>

                      {user.is_staff && (
                        <Link
                          to="/admin"
                          className="nav-dropdown-item"
                          onClick={closeMenus}
                        >
                          <i className="bi bi-speedometer2" style={{ color: 'var(--accent-lime)' }}></i>
                          Admin Dashboard
                        </Link>
                      )}

                      <Link
                        to="/my-listings"
                        className="nav-dropdown-item"
                        onClick={closeMenus}
                      >
                        <i className="bi bi-box-seam" style={{ color: 'var(--accent-lime)' }}></i>
                        My Listings &amp; Plan
                      </Link>

                      <Link
                        to="/products/add"
                        className="nav-dropdown-item"
                        onClick={closeMenus}
                      >
                        <i className="bi bi-plus-circle" style={{ color: 'var(--accent-lime)' }}></i>
                        Post New Listing
                      </Link>

                      <button
                        type="button"
                        onClick={handleLogout}
                        className="nav-dropdown-item text-danger"
                      >
                        <i className="bi bi-box-arrow-right"></i>
                        Log out
                      </button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link to="/login" className="nav-link nav-link-custom" onClick={closeMenus}>
                  Log in
                </Link>
                <Link
                  to="/register"
                  className="btn-lime justify-content-center"
                  style={{ textTransform: 'none', letterSpacing: '0.2px', fontSize: '0.88rem' }}
                  onClick={closeMenus}
                >
                  Sign up
                </Link>
              </>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
