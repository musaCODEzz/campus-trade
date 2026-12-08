import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import ProductForm from '../components/ProductForm';
import { productService, authService } from '../services/api';

export default function AddProduct() {
  const navigate = useNavigate();

  useEffect(() => {
    if (!authService.isAuthenticated()) {
      navigate('/login');
    }
  }, [navigate]);

  const handleCreate = async (formData) => {
    const newProduct = await productService.createProduct(formData);
    navigate(`/products/${newProduct.id}`);
  };

  return (
    <ProductForm
      heading="Post a Listing"
      subheading="Pass on books, electronics, and room gear to verified peers on campus."
      submitLabel="PUBLISH ITEM TO MARKETPLACE"
      loadingLabel="PUBLISHING LISTING..."
      onSubmit={handleCreate}
    />
  );
}
