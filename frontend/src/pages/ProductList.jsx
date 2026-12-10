import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import ProductCard from '../components/ProductCard';
import { productService } from '../services/api';
import { PRODUCT_CATEGORIES } from '../constants/productOptions';

export default function ProductList() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const selectedCategory = searchParams.get('category') || '';
  const searchQuery = searchParams.get('search') || '';
  const ordering = searchParams.get('ordering') || '-created_at';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

  const [searchInput, setSearchInput] = useState(searchQuery);
  const [prevSearchQuery, setPrevSearchQuery] = useState(searchQuery);
  const [hasNext, setHasNext] = useState(false);
  const [hasPrev, setHasPrev] = useState(false);

  if (searchQuery !== prevSearchQuery) {
    setPrevSearchQuery(searchQuery);
    setSearchInput(searchQuery);
  }

  const categories = [
    { code: '', label: 'All Items', icon: 'bi-grid' },
    ...PRODUCT_CATEGORIES,
  ];

  useEffect(() => {
    let ignore = false;
    const fetchProducts = async () => {
      setLoading(true);
      setError(null);
      try {
        const params = { page, ordering };
        if (selectedCategory) params.category = selectedCategory;
        if (searchQuery) params.search = searchQuery;

        const data = await productService.getProducts(params);
        if (!ignore) {
          setProducts(data.results || []);
          setTotalCount(data.count ?? (data.results || []).length);
          setHasNext(!!data.next);
          setHasPrev(!!data.previous);
        }
      } catch {
        if (!ignore) {
          setError('Unable to load marketplace listings right now. Please try again shortly.');
        }
      } finally {
        if (!ignore) setLoading(false);
      }
    };

    fetchProducts();
    return () => {
      ignore = true;
    };
  }, [selectedCategory, searchQuery, ordering, page]);

  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, value]) => {
      if (!value || (key === 'page' && Number(value) === 1) || (key === 'ordering' && value === '-created_at')) {
        next.delete(key);
      } else {
        next.set(key, String(value));
      }
    });
    setSearchParams(next);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    updateParams({ search: searchInput.trim(), page: 1 });
  };

  const handleCategoryClick = (code) => {
    updateParams({ category: code, page: 1 });
  };

  const handleSortChange = (e) => {
    updateParams({ ordering: e.target.value, page: 1 });
  };

  return (
    <div className="container py-5">
      {/* ─── Header & Search Bar Row ─── */}
      <div className="d-flex flex-column flex-md-row justify-content-between align-items-md-end gap-3 mb-4">
        <div>
          <h1 style={{ fontSize: '2.8rem', fontWeight: '800', letterSpacing: '-1px', marginBottom: '8px', color: 'var(--text-primary)' }}>
            Campus Marketplace<span style={{ color: 'var(--accent-lime)' }}>.</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '1.05rem', marginBottom: 0 }}>
            Buy and sell gear safely face-to-face on campus grounds.
          </p>
        </div>

        <search>
          <form onSubmit={handleSearchSubmit} className="d-flex gap-2" style={{ maxWidth: '400px', width: '100%' }}>
            <label htmlFor="marketplace-search" className="visually-hidden">
              Search listings
            </label>
            <input
              id="marketplace-search"
              name="search"
              type="search"
              className="search-input-dark"
              placeholder="Search laptops, books, kettles..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
            />
            <button type="submit" className="btn-search">
              SEARCH
            </button>
          </form>
        </search>
      </div>

      {/* ─── Category Filter Pills + Sort Row ─── */}
      <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 mb-5">
        <div className="d-flex flex-wrap gap-2">
          {categories.map((cat) => (
            <button
              key={cat.code}
              type="button"
              onClick={() => handleCategoryClick(cat.code)}
              className={`category-pill ${selectedCategory === cat.code ? 'active' : ''}`}
            >
              <i className={`bi ${cat.icon}`}></i>
              {cat.label}
            </button>
          ))}
        </div>

        <div className="d-flex align-items-center gap-3 flex-shrink-0">
          {!loading && (
            <span className="small text-nowrap" style={{ color: 'var(--text-secondary)' }}>
              {totalCount} {totalCount === 1 ? 'listing' : 'listings'}
            </span>
          )}
          <div className="d-flex align-items-center gap-2">
            <label htmlFor="marketplace-sort" className="small fw-semibold text-nowrap" style={{ color: 'var(--text-secondary)' }}>
              Sort:
            </label>
            <select
              id="marketplace-sort"
              className="form-select form-select-sm"
              style={{
                width: 'auto',
                backgroundColor: 'var(--card-bg)',
                color: 'var(--text-primary)',
                borderColor: 'var(--border-color)',
              }}
              value={ordering}
              onChange={handleSortChange}
            >
              <option value="-created_at">Newest First</option>
              <option value="price">Price: Low to High</option>
              <option value="-price">Price: High to Low</option>
            </select>
          </div>
        </div>
      </div>

      {/* ─── Error Alert ─── */}
      {error && (
        <div role="alert" className="alert alert-danger my-4">
          <i className="bi bi-exclamation-triangle-fill me-2"></i>
          {error}
        </div>
      )}

      {/* ─── Loading or Products Grid ─── */}
      {loading ? (
        <div className="text-center py-5 my-5">
          <div className="spinner-border" style={{ color: 'var(--accent-lime)' }} role="status"></div>
          <p className="text-secondary small mt-3">Loading CampusTrade listings...</p>
        </div>
      ) : products.length > 0 ? (
        <>
          <div className="row g-4 mb-5">
            {products.map((item) => (
              <div key={item.id} className="col-12 col-md-6 col-lg-4">
                <ProductCard product={item} />
              </div>
            ))}
          </div>

          <div className="d-flex justify-content-center align-items-center gap-3 pt-3">
            <button
              type="button"
              onClick={() => updateParams({ page: page - 1 })}
              disabled={!hasPrev}
              className="btn-outline-custom"
              style={{ opacity: hasPrev ? 1 : 0.4 }}
            >
              <i className="bi bi-arrow-left me-1"></i> PREVIOUS
            </button>

            <span className="small" style={{ color: 'var(--text-secondary)' }}>
              Page {page} &bull; Showing {products.length} of {totalCount}
            </span>

            <button
              type="button"
              onClick={() => updateParams({ page: page + 1 })}
              disabled={!hasNext}
              className="btn-outline-custom"
              style={{ opacity: hasNext ? 1 : 0.4 }}
            >
              NEXT <i className="bi bi-arrow-right ms-1"></i>
            </button>
          </div>
        </>
      ) : (
        <div className="text-center py-5 my-4 border border-secondary border-opacity-25 rounded-3 p-5">
          <div className="display-1 mb-3" style={{ color: 'var(--text-secondary)' }}>
            <i className="bi bi-box-seam"></i>
          </div>
          <h3 className="h4 mb-2" style={{ color: 'var(--text-primary)' }}>No items found</h3>
          <p className="text-secondary mb-4">
            {searchQuery
              ? `No products matched your search "${searchQuery}". Try another keyword.`
              : 'There are no listings in this category yet.'}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchInput('');
              setSearchParams({});
            }}
            className="btn-lime"
          >
            Clear Filters
          </button>
        </div>
      )}
    </div>
  );
}
