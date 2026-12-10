import { useState, lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, useLocation } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import CartDrawer from './components/CartDrawer';
import CampusBot from './components/CampusBot';
import CartProvider from './context/CartContext';
import ThemeProvider from './context/ThemeContext';
import Home from './pages/Home';
import About from './pages/About';
import Contact from './pages/Contact';
import ProductList from './pages/ProductList';
import MyListings from './pages/MyListings';
import AddProduct from './pages/AddProduct';
import EditProduct from './pages/EditProduct';
import ProductDetail from './pages/ProductDetail';
import Login from './pages/Login';
import Register from './pages/Register';
import ForgotPassword from './pages/ForgotPassword';
import NotFound from './pages/NotFound';
import { authService } from './services/api';

const AdminDashboard = lazy(() => import('./pages/AdminDashboard'));

function AppLayout({ user, setUser }) {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  return (
    <div className="d-flex flex-column min-vh-100">
      <Navbar user={user} setUser={setUser} />

      <main className="flex-grow-1">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/products" element={<ProductList />} />
          <Route path="/my-listings" element={<MyListings />} />
          <Route path="/products/add" element={<AddProduct setUser={setUser} />} />
          <Route path="/products/:id/edit" element={<EditProduct />} />
          <Route path="/products/:id" element={<ProductDetail />} />
          <Route
            path="/admin"
            element={
              <Suspense
                fallback={
                  <div className="ops-loading-screen">
                    <div className="spinner-border" style={{ color: 'var(--accent-lime)' }} role="status"></div>
                  </div>
                }
              >
                <AdminDashboard />
              </Suspense>
            }
          />
          <Route path="/login" element={<Login setUser={setUser} />} />
          <Route path="/register" element={<Register setUser={setUser} />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>

      {!isAdminRoute && <Footer />}
      <CartDrawer user={user} />
      <CampusBot key={user?.id ?? 'guest'} user={user} />
    </div>
  );
}

function App() {
  const [user, setUser] = useState(() => authService.getCurrentUser());

  return (
    <ThemeProvider>
      <Router>
        <CartProvider user={user}>
          <AppLayout user={user} setUser={setUser} />
        </CartProvider>
      </Router>
    </ThemeProvider>
  );
}

export default App;
