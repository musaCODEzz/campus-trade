import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import ProductForm from '../components/ProductForm';
import { productService, authService } from '../services/api';

export default function EditProduct() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      navigate('/login');
      return;
    }

    const fetchProduct = async () => {
      try {
        const data = await productService.getProduct(id);
        const currentUser = authService.getCurrentUser();
        const canEdit = Boolean(
          currentUser && (currentUser.username === data.seller || currentUser.is_staff)
        );
        if (!canEdit) {
          setError('You can only edit your own listings.');
        } else {
          setProduct(data);
        }
      } catch {
        setError('Could not load this listing.');
      } finally {
        setLoading(false);
      }
    };

    fetchProduct();
  }, [id, navigate]);

  const handleUpdate = async (formData) => {
    await productService.updateProduct(id, formData);
    navigate(`/products/${id}`);
  };

  if (loading) {
    return (
      <div className="container py-5 text-center">
        <div className="spinner-border my-5" style={{ color: 'var(--accent-lime)' }} role="status"></div>
        <p className="text-secondary">Loading listing...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container py-5 text-center">
        <div className="display-4 mb-3 text-danger">
          <i className="bi bi-shield-exclamation"></i>
        </div>
        <h2 className="mb-3" style={{ color: 'var(--text-primary)' }}>Access Denied</h2>
        <p className="text-secondary mb-4">{error}</p>
        <button onClick={() => navigate(`/products/${id}`)} className="btn-lime">
          <i className="bi bi-arrow-left me-1"></i> Back to Item
        </button>
      </div>
    );
  }

  return (
    <ProductForm
      heading="Edit Listing"
      subheading="Update your item details or upload additional photos."
      submitLabel="SAVE CHANGES"
      loadingLabel="SAVING CHANGES..."
      initialValues={product}
      existingImages={product.images || []}
      onSubmit={handleUpdate}
    />
  );
}
