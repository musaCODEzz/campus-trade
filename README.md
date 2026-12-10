# CampusTrade — Student-to-Student Campus Marketplace

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Django](https://img.shields.io/badge/Django-6.1.3-092E20?logo=django&logoColor=white)](https://www.djangoproject.com/)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev/)
[![DRF](https://img.shields.io/badge/DRF-3.18.3-red?logo=django)](https://www.django-rest-framework.org/)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev/)
[![M-Pesa](https://img.shields.io/badge/Daraja-M--Pesa_STK_Push-16a34a?logo=safaricom&logoColor=white)](https://developer.safaricom.co.ke/)

> **A decoupled full-stack campus marketplace built for Kenyan university students to buy, sell, and exchange textbooks, electronics, and hostel essentials directly on campus.**

* **Author & Sole Developer:** Musa Maxwell (eMobilis Fullstack Development Program)
* **Live Frontend (Vercel):** [https://campus-trade-self.vercel.app/](https://campus-trade-self.vercel.app/)
* **Live Backend API (Render):** [https://campus-trade-mtmj.onrender.com/](https://campus-trade-mtmj.onrender.com/)
* **UI Style:** Light & Dark theme toggle (`light-dark()` tokens, emerald green accents, Bootstrap 5.3 & Bootstrap Icons)

---

## Executive Summary & Author Note

**CampusTrade** addresses the everyday cost and trust challenges university students face each semester when buying and selling second-hand academic and hostel gear.

> **Project Ownership:** Although initially assigned as a group capstone, CampusTrade was built end-to-end by **Musa Maxwell** — covering PostgreSQL & Django data modeling, REST API design, JWT authentication, student OTP password reset, multi-photo Cloudinary storage, role-based analytics administration, the React Single Page Application (Light/Dark theme), CampusBot conversational discovery, and Safaricom M-Pesa Daraja STK Push integration.

---

## Business & Revenue Model (Direct Meetup + Semester Pass)

Every semester on Kenyan university campuses, students need an affordable way to pass on textbooks, calculators, laptops, and hostel items without losing money to informal brokers or risky off-campus handoffs:

1. **Free Listings for Students (2 Free Items):** Every student account starts with **2 free lifetime listings** (tracked cleanly by total listings created, even if an earlier listing is marked sold or deleted).
2. **Direct Campus Meetup (Zero Buyer Fees):** Buyers browse, save items across sellers into **Campus Cart**, and email sellers directly to meet in public campus areas, inspect the item in person, and settle directly seller-to-buyer. CampusTrade never holds or collects buyers' item money.
3. **Ksh 150 Semester Pass (M-Pesa STK Push):** Sellers posting **3 or more items** unlock unlimited listings for **4 months (120 days)** with a single **Ksh 150** Safaricom M-Pesa STK Push either from the **Post Item** page or inside **CampusBot**, with atomic server-side callback activation.

---

## System Architecture

CampusTrade uses a **decoupled cloud architecture**: a React SPA hosted on **Vercel** communicating over HTTPS/JWT with a Django REST Framework API hosted on **Render** backed by **PostgreSQL** and **Cloudinary**.

```text
┌────────────────────────────────────────────────────────────────────────┐
│                    REACT FRONTEND (Vercel / Vite 8)                    │
│                                                                        │
│   React 19 + React Router v7 + Bootstrap 5.3 + Recharts 3.11          │
│   ├── ThemeContext (2-state Light/Dark toggle, no-FOUC boot script)    │
│   ├── Centralized Axios client (Bearer JWT + silent 401 token refresh) │
│   ├── Campus Cart Drawer + Multi-photo ProductForm + SemesterPassCard  │
│   ├── CampusBot Widget (NL search, add-to-cart, in-chat STK Push)      │
│   └── 13 Pages: Home, About, Contact, Marketplace, Product Detail,     │
│       My Listings, Add/Edit Listing, Admin Dashboard, Auth & Reset     │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                     HTTPS / JSON & Multipart FormData
                     Authorization: Bearer <JWT_ACCESS_TOKEN>
                                    │
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                 DJANGO REST API BACKEND (Render / Gunicorn)            │
│                                                                        │
│   Django 6.1.3 + DRF 3.18.3 + SimpleJWT + WhiteNoise                   │
│   ├── accounts_app  → Registration, JWT login/refresh, Student OTP     │
│   │                   password reset (staff/superuser excluded), quota │
│   ├── products_app  → CRUD, My Listings, Cart, Pillow image validation │
│   ├── core_app      → Contact API, CampusBot API, Staff Analytics API  │
│   ├── payments_app  → Daraja OAuth2, Semester Pass STK Push & webhook  │
│   └── PostgreSQL (Render prod) / SQLite3 (dev) + Cloudinary media      │
└───────────────────────────────────┬────────────────────────────────────┘
                                    │
                       HTTPS (Safaricom Daraja API)
                                    ▼
┌────────────────────────────────────────────────────────────────────────┐
│                   SAFARICOM M-PESA DARAJA SANDBOX                      │
│                                                                        │
│   ├── OAuth 2.0 Bearer Token Generation                                │
│   ├── Lipa Na M-Pesa Online (Ksh 150 Semester Pass STK Push)           │
│   └── Atomic Webhook Recording → POST /api/mpesa/callback/             │
└────────────────────────────────────────────────────────────────────────┘
```

---

## Implemented Features

### 1. React SPA Frontend (`frontend/`)
* **Light & Dark Theme Toggle:** Native CSS `color-scheme: light dark` and `light-dark()` custom properties synchronized with Bootstrap `data-bs-theme`, OS preference fallback, and an instant navbar toggle button.
* **Marketplace Discovery & Sorting:** Live filtering across 6 categories (*Textbooks & Notes, Laptops & Electronics, Hostel & Furnishings, Kitchen & Appliances, Fashion & Wearables, Other Items*), keyword search, price sorting (*Newest*, *Price: Low to High*, *Price: High to Low*), URL query synchronization, and server-side pagination (`6` items per page).
* **My Listings & Seller Plan (`/my-listings`):** Dedicated student seller portal showing live quota/Semester Pass status, `All / Active / Sold` filters, and inline `Mark Sold / Relist`, `Edit`, and `Delete` actions.
* **Multi-Photo Upload & Interactive Gallery:** Up to `8` validated photos per upload (`<= 5 MB` each), instant preview removal, clickable gallery thumbnails on product detail, and buyer sold-status notices.
* **Campus Cart Drawer (`CartContext`):** Save items across multiple sellers into a persisted cart drawer with estimated total calculation and direct per-seller email meetup links.
* **CampusBot Floating Assistant:** Natural-language product and budget discovery (`"items under 1500"`, `"CLRS 3rd edition"`), direct add-to-cart commands, and in-chat Ksh 150 Semester Pass M-Pesa STK Push with live polling.
* **Accessible Auth & Student Password Reset:** Show/hide password toggle buttons (`PasswordInput`), case-insensitive email normalization, and a 2-step **Forgot Password** (`/forgot-password`) OTP flow strictly restricted to regular student accounts (staff and superuser accounts are blocked from public reset).
* **Role-Based Admin Operations Console (`/admin`):** Visible only to `is_staff` accounts; includes KPI summary cards, Recharts visualizations (*7-Day Activity AreaChart*, *STK Funnel PieChart*, *Category Inventory BarChart*), price-outlier flagging, CSV ledger export, and full Listing/Student/Message/M-Pesa management tabs.

### 2. Django REST Framework Backend
* **JWT Auth & Strict Account Security:** Password hashing via `create_user`, `1d` access / `7d` refresh SimpleJWT tokens, case-insensitive email uniqueness, and a hashed 6-digit `PasswordResetCode` (15-minute expiry, 5-attempt lockout) with strict `is_staff` / `is_superuser` exclusion.
* **Object-Level & Atomic Safeguards:** Custom `IsSellerOrReadOnly` permission, pre-save Pillow image verification (`Image.open().verify()`) wrapped in `@transaction.atomic` so bad files never consume seller quota, and database row locking (`select_for_update`) on M-Pesa callback processing.
* **Staff-Only Analytics & Moderation APIs:** Protected with DRF `IsAdminUser` (`403 Forbidden` for students), self-suspension safeguards, and CSV export support.

### 3. M-Pesa Daraja Integration (`payments_app/`, Sandbox)
* **Semester Pass (`POST /api/mpesa/semester-pass/`):** Validates student eligibility, formats Kenyan phone numbers (`07...` / `01...` / `+254...` to `2547XXXXXXXX`), sends a Ksh 150 Lipa Na M-Pesa STK Push, and activates the 120-day `SellerProfile.pass_expires_at` pass atomically upon `ResultCode == 0` callback confirmation.

---

## REST API Reference

| Method | Endpoint | Access | Purpose |
| :--- | :--- | :--- | :--- |
| `GET` | `/` | Public | JSON API service health & endpoint index |
| `POST` | `/api/auth/register/` | Public | Register a new student account (normalized unique email) |
| `POST` | `/api/auth/login/` | Public | Obtain JWT `access` & `refresh` tokens |
| `POST` | `/api/auth/token/refresh/` | Public | Refresh expired `access` token |
| `GET` | `/api/auth/user/` | Authenticated | Current user profile + seller listing quota & pass status |
| `POST` | `/api/auth/password-reset/request/` | Public | Request 6-digit email OTP (non-staff students only) |
| `POST` | `/api/auth/password-reset/confirm/` | Public | Confirm OTP & set new password (returns `403` for staff/admin) |
| `GET` | `/api/products/` | Public | List active listings (`?category=`, `?search=`, `?ordering=`, `?page=`) |
| `POST` | `/api/products/` | Authenticated | Create listing with up to 8 Pillow-validated photos & quota enforcement |
| `GET` | `/api/products/mine/` | Authenticated | List current student's active & sold listings + quota status |
| `GET` | `/api/products/<id>/` | Public | Retrieve listing details & gallery images |
| `PATCH` / `DELETE` | `/api/products/<id>/` | Seller / Staff | Update details, toggle `is_sold`, manage photos, or delete listing |
| `GET` / `POST` / `DELETE` | `/api/cart/` | Authenticated | View saved Campus Cart items, add item, or clear cart |
| `DELETE` | `/api/cart/<product_id>/` | Authenticated | Remove a single item from Campus Cart |
| `POST` | `/api/chat/` | Public / Auth | Query products, manage cart, or trigger Semester Pass STK Push |
| `POST` | `/api/mpesa/semester-pass/` | Authenticated | Send Ksh 150 Semester Pass M-Pesa STK Push |
| `POST` | `/api/mpesa/callback/` | Safaricom Webhook | Atomically record STK result & activate 120-day Semester Pass |
| `GET` | `/api/mpesa/status/<checkout_request_id>/` | Owner / Staff | Poll live transaction status & M-Pesa receipt number |
| `POST` | `/api/contact/` | Public | Submit student support / contact inquiry |
| `GET` | `/api/admin/dashboard/` | Staff Admin | KPIs, Recharts analytics, outlier flags, inventory, users, messages & ledger |
| `PATCH` | `/api/admin/users/<id>/toggle-active/` | Staff Admin | Activate or suspend student accounts (blocks self-suspension) |
| `DELETE` | `/api/admin/messages/<id>/` | Staff Admin | Delete a resolved contact message |

---

## Repository Structure

```text
campus-trade/
├── manage.py
├── requirements.txt
├── build.sh                      # Render build script (pip install, collectstatic, migrate)
├── README.md
├── .env.example                  # Documented environment variable template
│
├── campustrade/
│   ├── settings.py               # Django 6.1, DRF, SimpleJWT, Postgres, Cloudinary, Mailers, CORS
│   ├── urls.py                   # JSON API root + REST URL routing
│   └── wsgi.py
│
├── accounts_app/
│   ├── models.py                 # SellerProfile (quota/pass) & PasswordResetCode (OTP)
│   ├── serializers.py            # RegisterSerializer & UserSerializer (with live quota)
│   ├── api_views.py              # Register, CurrentUser, student-only PasswordReset APIs
│   ├── api_urls.py               # /api/auth/...
│   ├── admin.py                  # SellerProfileAdmin & PasswordResetCodeAdmin
│   └── tests.py                  # Auth, quota, email uniqueness & OTP lockout/admin-block tests
│
├── products_app/
│   ├── models.py                 # Product, ProductImage & CartItem models
│   ├── serializers.py            # ProductSerializer & CartItemSerializer
│   ├── permissions.py            # IsSellerOrReadOnly object-level permission
│   ├── api_views.py              # Product CRUD, MyProductsListView & Pillow validation
│   ├── api_urls.py               # /api/products/...
│   ├── cart_views.py / cart_urls.py # Campus Cart endpoints
│   ├── admin.py                  # ProductAdmin with ProductImageInline
│   └── tests.py                  # Multi-image CRUD, Pillow rejection, quota & Cart tests
│
├── core_app/
│   ├── models.py                 # ContactMessage model
│   ├── views.py                  # POST /api/contact/
│   ├── chatbot.py                # CampusBot NL search, Cart actions & Semester Pass STK Push
│   ├── api_views.py              # Staff-only AdminDashboard, Analytics & moderation APIs
│   ├── api_urls.py               # /api/admin/...
│   └── tests.py                  # Admin RBAC & CampusBot regression tests
│
├── payments_app/
│   ├── models.py                 # MpesaTransaction & SEMESTER_PASS_PRICE / DURATION constants
│   ├── mpesa.py                  # Phone formatter, Daraja OAuth2, Base64 password & STK Push
│   ├── api_views.py              # SemesterPassSTKPush, atomic MpesaCallback & status polling
│   ├── api_urls.py               # /api/mpesa/...
│   └── tests.py                  # 2-Free -> Ksh 150 quota enforcement & callback pass tests
│
└── frontend/
    ├── package.json              # React 19, Vite 8, React Router v7, Axios, Bootstrap 5.3, Recharts
    ├── index.html                # Meta color-scheme + zero-FOUC theme bootstrapper
    ├── public/
    │   ├── favicon.svg           # CampusTrade brand icon
    │   └── images/hero-campus.jpg
    └── src/
        ├── main.jsx
        ├── App.jsx               # ThemeProvider, CartProvider, route map & CampusBot shell
        ├── index.css             # CSS light-dark() design tokens & component styles
        ├── constants/
        │   └── productOptions.js # Categories, conditions & label helpers
        ├── context/
        │   ├── ThemeContext.jsx / useTheme.js
        │   └── CartContext.jsx / useCart.js
        ├── services/
        │   └── api.js            # Axios JWT client & REST service modules
        ├── components/
        │   ├── Navbar.jsx        # Responsive header, Light/Dark toggle, Cart & Account menu
        │   ├── Footer.jsx
        │   ├── PasswordInput.jsx # Accessible input with show/hide eye toggle
        │   ├── ProductCard.jsx
        │   ├── ProductForm.jsx   # Add/Edit form with multi-photo picker & wheel guard
        │   ├── SemesterPassCard.jsx # Ksh 150 M-Pesa STK Push card & receipt flow
        │   ├── CartDrawer.jsx    # Off-canvas Campus Cart & seller meetup links
        │   └── CampusBot.jsx     # Floating marketplace & Semester Pass assistant
        └── pages/
            ├── Home.jsx
            ├── About.jsx
            ├── Contact.jsx
            ├── ProductList.jsx   # Category/search/sort filters & URL param sync
            ├── ProductDetail.jsx # Gallery, Cart CTA, sold notice & owner/staff controls
            ├── MyListings.jsx    # Student seller listings, status tabs & quota overview
            ├── AddProduct.jsx    # Quota-aware posting & Semester Pass activation
            ├── EditProduct.jsx
            ├── AdminDashboard.jsx# Operations center with Recharts & moderation tables
            ├── Login.jsx
            ├── Register.jsx
            ├── ForgotPassword.jsx# 2-step student-only OTP password reset
            └── NotFound.jsx
```

---

## Local Development Setup

### Prerequisites
* **Python 3.12+** (with virtual environment), **Node.js 20+**, **Git**, and optionally **ngrok** (for live M-Pesa callbacks locally)

### 1. Backend Setup (Terminal 1)
```bash
git clone https://github.com/musaCODEzz/campus-trade.git
cd campus-trade

python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Edit `.env` with your local `SECRET_KEY` and Daraja Sandbox credentials (`MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_PASSKEY`). Leave `DATABASE_URL` and `CLOUDINARY_*` blank locally to use SQLite3 and `media/`. Password reset OTP codes print directly in the Django terminal when `DEBUG=True`.

Run migrations, create a staff/admin user, and launch the API server:
```bash
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 8000
```

### 2. Frontend Setup (Terminal 2)
```bash
cd frontend
npm install
npm run dev
```
* Frontend runs at `http://localhost:5173/`
* Backend API runs at `http://localhost:8000/api/`

### 3. Production Environment Variables (Render + Vercel)
Set these on **Render** (`DEBUG=False`):
* **Required Core:** `SECRET_KEY`, `DEBUG=False`, `ALLOWED_HOSTS`, `DATABASE_URL` (PostgreSQL), `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS`
* **Media & Payments:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `MPESA_ENVIRONMENT`, `MPESA_CONSUMER_KEY`, `MPESA_CONSUMER_SECRET`, `MPESA_SHORTCODE`, `MPESA_PASSKEY`, `MPESA_CALLBACK_URL`
* **Student Password Reset Email (SMTP):** `EMAIL_HOST` (e.g. `smtp.gmail.com`), `EMAIL_PORT` (`587`), `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD` (App Password), `DEFAULT_FROM_EMAIL`
* **Vercel Frontend:** `VITE_API_URL=https://campus-trade-mtmj.onrender.com/api`

---

## Verification & Quality Checks

```bash
# Run full Django test suite
./venv/bin/python manage.py test -v 2

# Run production Django deployment security checklist
DEBUG=False SECRET_KEY='replace-with-fifty-plus-char-production-secret-key-value' ./venv/bin/python manage.py check --deploy

# Run ESLint & Vite production bundle
cd frontend && npm run lint && npm run build
```

---

## Design Tokens (`frontend/src/index.css`)

```css
:root {
  color-scheme: light dark;

  --bg-dark: light-dark(#f8fafc, #0b1117);
  --card-bg: light-dark(#ffffff, #121a24);
  --surface-muted: light-dark(#f1f5f9, #192330);
  --border-color: light-dark(#e2e8f0, #263344);
  --text-primary: light-dark(#0f172a, #f1f5f9);
  --text-secondary: light-dark(#334155, #94a3b8);
  --accent-lime: light-dark(#16a34a, #22c55e);
  --accent-lime-hover: light-dark(#15803d, #16a34a);
}
```

---

## License

Licensed under the **MIT License**. Built by **Musa Maxwell** — eMobilis Fullstack Software Development Program (2026).
