# Retail Store Billing and Stock Management System

IWT mini project built with HTML, CSS, JavaScript, Python (Flask), and SQLite.

## Tech Stack
- Frontend: HTML5, CSS3, Tailwind CSS, JavaScript (ES6), Chart.js
- Backend: Python 3, Flask, Flask-CORS
- Database: SQLite3 (`backend/schema.sql`)

## Features
- POS Billing counter with barcode/SKU search, cart management, hold/resume bills, discount, loyalty points, and GST (CGST + SGST) calculation
- Printable A4 GST invoice and 80mm thermal receipt
- Product inventory management (add, edit, delete, quick restock) with cost price, margin, batch number, and expiry date alerts
- Supplier directory and Purchase Order restock form
- Stock movement log tracking sales, restocks, returns, and manual adjustments
- Sales history with one-click refund (restores stock automatically)
- Customer list with loyalty points (1 point per Rs. 100 spent)
- Analytics charts for revenue, gross profit, category sales, and payment modes
- Role toggle for Admin and Cashier (`admin / admin123`, `cashier / cashier123`)

## How to Run Locally

### With Python Backend (Flask + SQLite)
- Windows: double-click `run.bat`
- Linux / Mac: run `chmod +x run.sh && ./run.sh`
- Open `http://127.0.0.1:5000` in your browser.

### Frontend Only
Open `frontend/index.html` directly in any browser. If the Flask server is not running, the app uses browser `localStorage` automatically.
