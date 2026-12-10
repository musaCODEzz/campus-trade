import { Link } from 'react-router-dom';

const CATEGORIES = [
  {
    code: 'textbooks',
    icon: 'bi-book',
    title: 'Textbooks & Course Notes',
    description:
      'Pass on your semester textbooks, past papers, and revision notes to fellow students at fair prices.',
  },
  {
    code: 'electronics',
    icon: 'bi-laptop',
    title: 'Laptops & Engineering Gear',
    description:
      'Used laptops, scientific calculators, and lab equipment tested face-to-face before you pay.',
  },
  {
    code: 'hostel',
    icon: 'bi-lamp',
    title: 'Hostel & Room Essentials',
    description:
      'Kettles, study lamps, curtains, and room furniture when moving in or clearing out after finals.',
  },
];

export default function Home() {
  return (
    <div className="container py-5 my-md-4">
      {/* ─── Hero Section ─── */}
      <section className="hero-banner mb-5">
        <h1
          className="fw-bolder text-white mb-4"
          style={{
            fontSize: 'clamp(3rem, 7vw, 5rem)',
            letterSpacing: '-2px',
            lineHeight: '0.95',
            fontWeight: '800',
          }}
        >
          Campus<br />
          Trade<span style={{ color: 'var(--accent-lime)' }}>.</span>
        </h1>

        <div className="row g-4 align-items-start mb-4 pb-2">
          <div className="col-lg-5">
            <p
              className="mb-0"
              style={{
                fontSize: '1.4rem',
                color: '#f1f1f1',
                fontWeight: '400',
                lineHeight: '1.35',
              }}
            >
              Buy, sell &amp; pass on gear with verified students.
            </p>
          </div>
          <div className="col-lg-7">
            <p
              className="mb-0"
              style={{
                fontSize: '1.02rem',
                lineHeight: '1.7',
                color: '#cccccc',
                fontWeight: '400',
              }}
            >
              A campus marketplace built for university students. From course textbooks and calculators
              to laptops and hostel essentials, trade safely face-to-face on campus grounds.
            </p>
          </div>
        </div>

        <div className="d-flex flex-wrap gap-3 mt-4">
          <Link to="/products" className="btn-lime">
            Explore Items <i className="bi bi-arrow-up-right ms-1"></i>
          </Link>
          <Link to="/products/add" className="btn-outline-custom">
            Post an Item
          </Link>
        </div>
      </section>

      {/* ─── 3 Category Sections ─── */}
      <div className="row g-4 pt-2">
        {CATEGORIES.map((item) => (
          <div key={item.title} className="col-md-4">
            <Link to={`/products?category=${item.code}`} className="feature-card">
              <div>
                <div className="mb-3" style={{ color: 'var(--accent-lime)', fontSize: '1.5rem' }}>
                  <i className={`bi ${item.icon}`}></i>
                </div>
                <h3
                  style={{
                    fontSize: '1.15rem',
                    fontWeight: '700',
                    color: 'var(--text-primary)',
                    marginBottom: '10px',
                  }}
                >
                  {item.title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem', lineHeight: '1.6', marginBottom: '16px' }}>
                  {item.description}
                </p>
              </div>
              <span style={{ color: 'var(--accent-lime)', fontSize: '0.85rem', fontWeight: '600' }}>
                Browse listings <i className="bi bi-arrow-right ms-1"></i>
              </span>
            </Link>
          </div>
        ))}
      </div>
    </div>
  );
}
