# CampusTrade — Student-to-Student Campus Marketplace

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Django](https://img.shields.io/badge/Django-6.1.3-092E20?logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![DRF](https://img.shields.io/badge/DRF-3.18.3-red?logo=django)](https://www.django-rest-framework.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![M-Pesa](https://img.shields.io/badge/Daraja-M--Pesa_STK_Push-16a34a?logo=safaricom&logoColor=white)](https://developer.safaricom.co.ke/)

> **A decoupled full-stack campus marketplace built for Kenyan university students to buy, sell, and exchange textbooks, electronics, and hostel essentials directly on campus.**

* **Author & Sole Developer:** Musa Maxwell (eMobilis Fullstack Development Program)
* **Backend Deployment (Render):** [https://campus-trade-mtmj.onrender.com/](https://campus-trade-mtmj.onrender.com/)
* **UI Style:** Clean light theme (`#f8fafc` surface, `#ffffff` cards, `#16a34a` emerald green accents) with Bootstrap 5.3 and Bootstrap Icons

---

## Executive Summary & Author Note

**CampusTrade** addresses the everyday cost and trust challenges university students face each semester when buying and selling second-hand academic and hostel gear.

> **Project Ownership:** Although initially assigned as a group capstone, CampusTrade was built end-to-end by **Musa Maxwell** — covering Django data modeling, REST API design, JWT authentication, multi-photo uploads, role-based administration, the React Single Page Application, and Safaricom M-Pesa Daraja sandbox integration.

---

## The Problem & Solution

Every semester on Kenyan university campuses:
1. Incoming and continuing students pay high retail prices for textbooks, scientific calculators, laptops, and hostel appliances.
2. Graduating or relocating students struggle to sell quality items quickly without losing value to informal brokers.
3. Unverified buyers/sellers and informal payment handoffs create safety and fake-SMS risks.

**How CampusTrade solves this:**
* **Direct Student Listings:** Peer-to-peer marketplace organized into 6 campus categories with search and pagination.
* **Multiple Product Photos:** Sellers upload multiple photos per listing so buyers inspect items before meeting up.
* **Role-Based Security:** Only the seller (or staff) can edit/delete a listing, and only staff accounts can access the Admin Dashboard.
* **In-Person M-Pesa STK Push (Daraja Sandbox):** Once buyer and seller meet on campus and confirm the item, the seller initiates a server-validated STK Push prompt directly from the listing page, with live status polling and callback recording.

---

## System Architecture

CampusTrade uses a **decoupled architecture**: a Django REST Framework API backend serving a React SPA frontend (while retaining Django MVT templates for heritage comparison and Django Admin).

```text
┌────────────────────────────────────────────────────────────────────────┐
│                      REACT FRONTEND (Vite — Port 5173)                 │
│                                                                        │
│   React 19 + React Router v7 + Bootstrap 5.3 + Bootstrap Icons         │
│   ├── Centralized Axios client (Bearer JWT + silent 401 token refresh) │
│   ├── Shared ProductForm with multi-image FormData upload & previews   │
│   ├── MpesaPromptBox with 3-second live transaction status polling     │
│   └── 10 Pages: Home, About, Contact, Marketplace, Product Detail,     │
│       Add Listing, Edit Listing, Admin Dashboard, Login, Register      │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                     HTTP / JSON & Multipart FormData
                     Authorization: Bearer <JWT_ACCESS_TOKEN>
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                DJANGO REST API BACKEND (Port 8000)                     │
│                                                                        │
│   Django 6.1.3 + Django REST Framework 3.18.3 + SimpleJWT              │
│   ├── accounts_app  → Registration, JWT login/refresh, current user    │
│   ├── products_app  → CRUD, search/category filters, ProductImage      │
│   ├── core_app      → Contact API, staff-only Admin Dashboard API      │
│   ├── payments_app  → M-Pesa Daraja OAuth2, STK Push, callback, status │
│   └── SQLite3 (local dev) + Pillow media uploads + WhiteNoise          │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                       HTTPS (Daraja API + ngrok tunnel)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   SAFARICOM M-PESA DARAJA SANDBOX                      │
│                                                                        │
│   ├── OAuth 2.0 Bearer Token Generation                                │
│   ├── Lipa Na M-Pesa Online (STK Push /processrequest)                 │
│   └── Async Payment Webhook → POST /api/mpesa/callback/                │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Implemented Features

### 1. React SPA Frontend (`frontend/`)
* **Light Theme & Campus Hero:** Crisp off-white/slate palette with emerald green CTAs, a real campus marketplace hero image, 3 interactive category cards, 3-zone navbar with account dropdown, and a 3-column footer.
* **Marketplace Discovery:** Live filtering across 6 categories (*Textbooks & Notes, Laptops & Electronics, Hostel & Furnishings, Kitchen & Appliances, Fashion & Wearables, Other Items*), keyword search, and server-side pagination (`6` items per page).
* **Multi-Photo Upload & Interactive Gallery:** Sellers can attach multiple photos when creating or editing a listing, preview and remove photos before saving, and buyers can browse clickable thumbnails on the product detail page.
* **Owner Listing Controls:** Authenticated sellers can edit details/photos (`/products/:id/edit`) or delete their own listings with inline confirmation.
* **Role-Based Admin Dashboard (`/admin`):** Visible only to `is_staff` accounts; displays KPI summary cards and 4 management tabs (**Listings**, **Students**, **Messages**, **M-Pesa Payments**) with inline moderation controls.

### 2. Django REST Framework Backend
* **Stateless JWT Auth:** Registration (`User.objects.create_user` password hashing), login, token refresh (`1d` access / `7d` refresh), and current user profile (`id`, `username`, `email`, `is_staff`).
* **Object-Level Permissions:** Custom `IsSellerOrReadOnly` permission enforces that only the product owner (or staff) can `PUT`, `PATCH`, or `DELETE` a listing.
* **Staff-Only Admin APIs:** Protected with DRF `IsAdminUser`, returning `403 Forbidden` to non-staff users, with safeguards preventing admins from suspending their own account.
* **Relational Media Storage:** Separate `ProductImage` model (`ForeignKey` with `CASCADE`) so each `Product` supports unlimited photos without cluttering the `Product` table.

### 3. M-Pesa Daraja Integration (`payments_app/`, Sandbox)
* **Seller-Initiated In-Person Prompt:** On their product page, the seller enters the buyer's Kenyan phone number (`07...`, `01...`, or `+254...`), formatted automatically into `254XXXXXXXXX`.
* **Server-Side Price Trust:** Amount is always read from `product.price` in the database rather than trusting client input.
* **Transaction Tracking & Webhook:** Saves `MpesaTransaction` (`PENDING`, `PAID`, `FAILED`) keyed by Safaricom's unique `CheckoutRequestID`. When `/api/mpesa/callback/` receives `ResultCode == 0`, Django stores the `MpesaReceiptNumber`, marks the transaction `PAID`, and sets `product.is_sold = True`.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend** | React 19, Vite 8, JavaScript (ES6+), JSX |
| **Routing & HTTP** | React Router DOM v7, Axios (request/response interceptors) |
| **Styling & Icons** | CSS3 Custom Properties, Bootstrap 5.3, Bootstrap Icons |
| **Backend** | Python 3, Django 6.1.3, Django REST Framework 3.18.3 |
| **Auth & Media** | `djangorestframework-simplejwt`, Pillow 13 |
| **Payments** | Safaricom Daraja API (Sandbox OAuth2 + STK Push), `requests`, `python-dotenv` |
| **Database** | SQLite3 (local development) |
| **Static & WSGI** | WhiteNoise, Gunicorn |

---

## API Reference

| Method | Endpoint | Description | Permission |
|---|---|---|---|
| `POST` | `/api/auth/register/` | Register a new student account | Public |
| `POST` | `/api/auth/login/` | Authenticate & receive JWT access/refresh tokens | Public |
| `POST` | `/api/auth/token/refresh/` | Refresh an expired access token | Public |
| `GET` | `/api/auth/user/` | Get logged-in user profile (`id`, `username`, `email`, `is_staff`) | Authenticated |
| `GET` | `/api/products/` | List unsold products (`?category=`, `?search=`, `?page=`) | Public |
| `POST` | `/api/products/` | Create product (`multipart/form-data`, multiple `images`) | Authenticated |
| `GET` | `/api/products/<id>/` | Retrieve single product with all images | Public |
| `PATCH` / `PUT` | `/api/products/<id>/` | Update product details, add images, or remove `delete_image_ids` | Seller or Staff |
| `DELETE` | `/api/products/<id>/` | Delete a product and cascade-delete its images | Seller or Staff |
| `POST` | `/api/contact/` | Submit a contact form message | Public |
| `POST` | `/api/mpesa/stk-push/` | Seller initiates Daraja STK Push for their product | Authenticated (Seller) |
| `POST` | `/api/mpesa/callback/` | Safaricom async callback webhook | Public (Webhook) |
| `GET` | `/api/mpesa/status/<checkout_id>/` | Poll live transaction status & receipt number | Authenticated (Seller/Staff) |
| `GET` | `/api/admin/dashboard/` | Platform KPIs, products, users, messages, M-Pesa records | Staff (`IsAdminUser`) |
| `PATCH` | `/api/admin/users/<id>/toggle-active/` | Suspend or reactivate a student account | Staff (`IsAdminUser`) |
| `DELETE` | `/api/admin/messages/<id>/` | Delete a contact message | Staff (`IsAdminUser`) |

---

## Repository Structure

```text
campus-trade/
├── manage.py
├── requirements.txt
├── build.sh
├── README.md
├── .env                          # Local secrets (gitignored — never committed)
│
├── campustrade/
│   ├── settings.py               # Django, DRF, JWT, CORS, Media & M-Pesa env config
│   ├── urls.py                   # Root URL router + DEBUG media serving
│   └── wsgi.py
│
├── accounts_app/
│   ├── serializers.py            # RegisterSerializer & UserSerializer (with is_staff)
│   ├── api_views.py              # RegisterAPIView, CurrentUserAPIView
│   ├── api_urls.py               # /api/auth/...
│   └── views.py / urls.py        # Heritage Django MVT auth views
│
├── products_app/
│   ├── models.py                 # Product & ProductImage models
│   ├── serializers.py            # ProductSerializer & ProductImageSerializer
│   ├── permissions.py            # IsSellerOrReadOnly object-level permission
│   ├── api_views.py              # ListCreate & RetrieveUpdateDestroy multipart views
│   ├── api_urls.py               # /api/products/...
│   ├── admin.py                  # ProductAdmin with ProductImageInline
│   └── tests.py                  # Multi-image CRUD & 403 permission tests
│
├── core_app/
│   ├── models.py                 # ContactMessage model
│   ├── views.py / urls.py        # MVT views + POST /api/contact/
│   ├── api_views.py              # AdminDashboard, ToggleUserActive, DeleteMessage APIs
│   ├── api_urls.py               # /api/admin/...
│   └── tests.py                  # Staff-only admin permission & action tests
│
├── payments_app/
│   ├── models.py                 # MpesaTransaction (PENDING / PAID / FAILED)
│   ├── mpesa.py                  # Phone formatter, Daraja OAuth2, Base64 password, STK Push
│   ├── api_views.py              # STKPush, MpesaCallback, TransactionStatus views
│   ├── api_urls.py               # /api/mpesa/...
│   └── admin.py                  # MpesaTransactionAdmin
│
└── frontend/
    ├── package.json              # React 19, Vite 8, React Router v7, Axios, Bootstrap 5.3
    ├── index.html
    ├── public/images/
    │   └── hero-campus.jpg       # Campus marketplace hero background photo
    └── src/
        ├── main.jsx              # React root + Bootstrap CSS & Bootstrap Icons
        ├── App.jsx               # Router & top-level auth state
        ├── index.css             # Light theme tokens & component styles
        ├── constants/
        │   └── productOptions.js # Shared categories, conditions & label helpers
        ├── services/
        │   └── api.js            # Axios instance, JWT interceptors & service modules
        ├── components/
        │   ├── Navbar.jsx        # 3-zone header with user dropdown & staff Admin link
        │   ├── Footer.jsx        # 3-column campus footer
        │   ├── ProductCard.jsx   # Listing card with cover thumbnail & image count
        │   ├── ProductForm.jsx   # Shared Add/Edit form with multi-photo picker
        │   └── MpesaPromptBox.jsx# Seller STK Push prompt & live status polling
        └── pages/
            ├── Home.jsx
            ├── About.jsx
            ├── Contact.jsx
            ├── ProductList.jsx
            ├── ProductDetail.jsx
            ├── AddProduct.jsx
            ├── EditProduct.jsx
            ├── AdminDashboard.jsx
            ├── Login.jsx
            └── Register.jsx
```

---

## Local Development Setup

### Prerequisites
* **Python 3.10+**, **Node.js 18+**, **Git**, and **ngrok** (for local M-Pesa callbacks)

### 1. Clone & Set Up Backend (Terminal 1)
```bash
git clone https://github.com/musaCODEzz/campus-trade.git
cd campus-trade

python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
```

Create a `.env` file in the project root (next to `manage.py`) with your Safaricom Daraja Sandbox credentials:
```env
MPESA_ENVIRONMENT=sandbox
MPESA_CONSUMER_KEY=your_daraja_consumer_key
MPESA_CONSUMER_SECRET=your_daraja_consumer_secret
MPESA_SHORTCODE=174379
MPESA_PASSKEY=your_daraja_sandbox_passkey
MPESA_CALLBACK_URL=https://your-ngrok-url.ngrok-free.app/api/mpesa/callback/
```

Run migrations, create a staff/admin account, and start Django:
```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 8000
```

### 2. Start Frontend (Terminal 2)
```bash
cd frontend
npm install
npm run dev
```
* Frontend runs at `http://localhost:5173/`
* Backend API runs at `http://localhost:8000/api/`

### 3. Expose Local Callback Tunnel for M-Pesa (Terminal 3, Optional)
```bash
ngrok http 8000
```
Copy the generated `https://...ngrok-free.app` Forwarding URL into `MPESA_CALLBACK_URL` in `.env` and restart Django.

### 4. Run Tests & Lint
```bash
# Backend tests (from project root)
python manage.py test

# Frontend lint & production build (from frontend/)
npm run lint && npm run build
```

---

## Design Tokens (`frontend/src/index.css`)

```css
:root {
  --bg-dark: #f8fafc;          /* Light page canvas */
  --card-bg: #ffffff;          /* Card surface */
  --border-color: #e2e8f0;     /* Subtle slate dividers */
  --text-primary: #0f172a;     /* Primary dark slate headings */
  --text-secondary: #334155;   /* Secondary body copy & labels */
  --accent-lime: #16a34a;      /* Primary emerald brand accent */
  --accent-lime-hover: #15803d;/* Hover accent */
}
```

---

## Roadmap / Production Hardening

Planned improvements before full public launch:
* **Production Environment Hardening:** Move `SECRET_KEY`, `DEBUG`, `ALLOWED_HOSTS`, and frontend `VITE_API_URL` fully into environment variables.
* **Persistent Database & Media Storage:** Migrate from SQLite3/local `media/` to PostgreSQL and cloud object storage (Cloudinary or S3) for Render persistence.
* **M-Pesa Production & Escrow:** Apply for Daraja Go-Live with a registered Paybill/Till, add callback amount/IP verification, and build optional escrow holding with B2C seller payouts.

---

## License

Licensed under the **MIT License**. Built by **Musa Maxwell** — eMobilis Fullstack Software Development Program (2026).
