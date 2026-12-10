import { useState, useEffect, useRef } from 'react';
import { PRODUCT_CATEGORIES, PRODUCT_CONDITIONS } from '../constants/productOptions';

/**
 * Shared product form used by both AddProduct and EditProduct.
 */
export default function ProductForm({
  heading,
  subheading,
  submitLabel,
  loadingLabel,
  initialValues,
  existingImages = [],
  banner = null,
  onSubmit,
}) {
  const [title, setTitle] = useState(initialValues?.title || '');
  const [category, setCategory] = useState(initialValues?.category || 'textbooks');
  const [condition, setCondition] = useState(initialValues?.condition || 'like_new');
  const [price, setPrice] = useState(initialValues?.price ?? '');
  const [description, setDescription] = useState(initialValues?.description || '');

  const [newImages, setNewImages] = useState([]);
  const [removedImageIds, setRemovedImageIds] = useState([]);
  const newImagesRef = useRef([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    newImagesRef.current = newImages;
  }, [newImages]);

  useEffect(() => {
    return () => {
      newImagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const handleFileChange = (e) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length > 0) {
      const mapped = picked.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }));
      setNewImages((prev) => [...prev, ...mapped]);
    }
    e.target.value = '';
  };

  const removeNewFile = (index) => {
    setNewImages((prev) => {
      const target = prev[index];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((_, i) => i !== index);
    });
  };

  const toggleRemoveExisting = (imgId) => {
    setRemovedImageIds((prev) =>
      prev.includes(imgId) ? prev.filter((id) => id !== imgId) : [...prev, imgId]
    );
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    const numericPrice = parseFloat(price);
    if (numericPrice <= 0 || Number.isNaN(numericPrice)) {
      setError('Please enter a valid price in Ksh.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title);
    formData.append('category', category);
    formData.append('condition', condition);
    formData.append('price', numericPrice.toFixed(2));
    formData.append('description', description);

    newImages.forEach((item) => {
      formData.append('images', item.file);
    });
    removedImageIds.forEach((imgId) => {
      formData.append('delete_image_ids', imgId);
    });

    setLoading(true);
    try {
      await onSubmit(formData);
    } catch (err) {
      const respData = err.response?.data;
      if (respData && typeof respData === 'object' && !Array.isArray(respData)) {
        if (respData.error) {
          setError(respData.error);
        } else {
          const firstKey = Object.keys(respData)[0];
          const msg = firstKey ? respData[firstKey] : null;
          setError(
            msg ? `${firstKey.toUpperCase()}: ${Array.isArray(msg) ? msg[0] : msg}` : 'Could not save listing.'
          );
        }
      } else {
        setError('Could not save listing right now. Please try again in a moment.');
      }
    } finally {
      setLoading(false);
    }
  };

  const visibleExisting = existingImages.filter((img) => !removedImageIds.includes(img.id));

  return (
    <div className="container py-5">
      <div className="auth-container" style={{ maxWidth: '640px' }}>
        <div className="text-center mb-4">
          <h1 style={{ fontSize: '1.9rem', fontWeight: '800', color: 'var(--text-primary)', letterSpacing: '-0.5px' }}>
            {heading}<span style={{ color: 'var(--accent-lime)' }}>.</span>
          </h1>
          <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginTop: '6px' }}>
            {subheading}
          </p>
        </div>

        {banner}

        {error && (
          <div
            className="alert alert-danger py-2 px-3 mb-4"
            style={{
              background: 'rgba(220, 38, 38, 0.08)',
              border: '1px solid rgba(220, 38, 38, 0.3)',
              color: '#b91c1c',
              fontSize: '0.88rem',
              borderRadius: '6px',
            }}
          >
            <i className="bi bi-exclamation-triangle-fill me-2"></i>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="mb-3">
            <label htmlFor="product-title" className="form-label-dark">Item Title</label>
            <input
              id="product-title"
              name="title"
              type="text"
              required
              className="form-control-dark"
              placeholder="e.g. Introduction to Algorithms (CLRS) - 3rd Edition"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="row g-3 mb-3">
            <div className="col-md-6">
              <label htmlFor="product-category" className="form-label-dark">Category</label>
              <select
                id="product-category"
                name="category"
                className="form-control-dark"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                style={{ cursor: 'pointer' }}
              >
                {PRODUCT_CATEGORIES.map((cat) => (
                  <option key={cat.code} value={cat.code}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="col-md-6">
              <label htmlFor="product-condition" className="form-label-dark">Condition</label>
              <select
                id="product-condition"
                name="condition"
                className="form-control-dark"
                value={condition}
                onChange={(e) => setCondition(e.target.value)}
                style={{ cursor: 'pointer' }}
              >
                {PRODUCT_CONDITIONS.map((cond) => (
                  <option key={cond.code} value={cond.code}>
                    {cond.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mb-3">
            <label htmlFor="product-price" className="form-label-dark">Price (Ksh)</label>
            <input
              id="product-price"
              name="price"
              type="number"
              required
              step="0.01"
              min="1"
              className="form-control-dark"
              placeholder="e.g. 2500"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              onWheel={(e) => e.currentTarget.blur()}
            />
          </div>

          <div className="mb-3">
            <label htmlFor="product-description" className="form-label-dark">Description</label>
            <textarea
              id="product-description"
              name="description"
              required
              rows={4}
              className="form-control-dark"
              placeholder="Provide details about condition, included accessories, campus pickup location..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {/* Product Photos Upload */}
          <div className="mb-4">
            <label htmlFor="product-photos" className="form-label-dark">
              <i className="bi bi-images me-2" style={{ color: 'var(--accent-lime)' }}></i>
              Product Photos (You can select multiple)
            </label>
            <input
              id="product-photos"
              name="images"
              type="file"
              multiple
              accept="image/*"
              className="form-control-dark"
              onChange={handleFileChange}
            />

            {(visibleExisting.length > 0 || newImages.length > 0) && (
              <div className="d-flex flex-wrap gap-2 mt-3">
                {visibleExisting.map((img) => (
                  <div
                    key={`existing-${img.id}`}
                    className="position-relative"
                    style={{ width: '84px', height: '84px' }}
                  >
                    <img
                      src={img.image}
                      alt="Existing product"
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => toggleRemoveExisting(img.id)}
                      aria-label="Remove existing photo"
                      style={{
                        position: 'absolute',
                        top: '-6px',
                        right: '-6px',
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        border: 'none',
                        background: '#dc2626',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <i className="bi bi-x"></i>
                    </button>
                  </div>
                ))}

                {newImages.map((item, idx) => (
                  <div
                    key={`new-${idx}`}
                    className="position-relative"
                    style={{ width: '84px', height: '84px' }}
                  >
                    <img
                      src={item.previewUrl}
                      alt={`Upload preview ${idx + 1}`}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        borderRadius: '6px',
                        border: '2px solid var(--accent-lime)',
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => removeNewFile(idx)}
                      aria-label="Remove selected photo"
                      style={{
                        position: 'absolute',
                        top: '-6px',
                        right: '-6px',
                        width: '22px',
                        height: '22px',
                        borderRadius: '50%',
                        border: 'none',
                        background: '#dc2626',
                        color: '#ffffff',
                        fontSize: '0.75rem',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                      }}
                    >
                      <i className="bi bi-x"></i>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="btn-lime w-100 justify-content-center py-3"
            style={{ fontSize: '0.92rem', letterSpacing: '1px' }}
          >
            {loading && (
              <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>
            )}
            {loading ? (
              loadingLabel
            ) : (
              <>
                {submitLabel} <i className="bi bi-arrow-right ms-1"></i>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
}
