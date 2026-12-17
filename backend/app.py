"""Retail Store POS - Flask REST API & Static Frontend Server."""

import csv
import io
import os
import sqlite3
import time
from datetime import datetime
from flask import Flask, Response, jsonify, request, send_from_directory
from flask_cors import CORS

from seed import DB_PATH, hash_password, init_db

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
FRONTEND_DIR = os.path.abspath(os.path.join(BASE_DIR, "..", "frontend"))

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="")
CORS(app)
init_db(force_reset=False)


def get_db() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    return conn


# Frontend Routes
@app.route("/")
def serve_index():
    return send_from_directory(FRONTEND_DIR, "index.html")


@app.route("/<path:path>")
def serve_static(path: str):
    full_path = os.path.join(FRONTEND_DIR, path)
    if os.path.isfile(full_path):
        return send_from_directory(FRONTEND_DIR, path)
    return send_from_directory(FRONTEND_DIR, "index.html")


# Auth Api
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "Retail Store POS API", "database": "SQLite3"})


@app.route("/api/auth/login", methods=["POST"])
def login():
    data = request.get_json(silent=True) or {}
    username = (data.get("username") or "").strip().lower()
    password = data.get("password") or ""
    conn = get_db()
    user = conn.execute(
        "SELECT id, username, full_name, role, password_hash FROM users WHERE username = ?",
        (username,),
    ).fetchone()
    conn.close()
    if not user or user["password_hash"] != hash_password(password):
        return jsonify({"error": "Invalid username or password"}), 401
    return jsonify({
        "user": {
            "id": user["id"],
            "username": user["username"],
            "fullName": user["full_name"],
            "role": user["role"],
        }
    })


# Bootstrap State
@app.route("/api/bootstrap", methods=["GET"])
def bootstrap():
    conn = get_db()
    products = [dict(r) for r in conn.execute("SELECT * FROM products ORDER BY name ASC").fetchall()]
    suppliers = [dict(r) for r in conn.execute("SELECT * FROM suppliers ORDER BY name ASC").fetchall()]
    customers = [dict(r) for r in conn.execute("SELECT * FROM customers ORDER BY total_spent DESC").fetchall()]
    bills = [dict(r) for r in conn.execute("SELECT * FROM bills ORDER BY created_at DESC").fetchall()]
    for b in bills:
        items = conn.execute("SELECT * FROM bill_items WHERE invoice_no = ?", (b["invoice_no"],)).fetchall()
        b["items"] = [dict(i) for i in items]
    movements = [dict(r) for r in conn.execute("SELECT * FROM stock_movements ORDER BY id DESC LIMIT 100").fetchall()]
    conn.close()
    return jsonify({
        "products": products,
        "suppliers": suppliers,
        "customers": customers,
        "bills": bills,
        "movements": movements,
    })


# Products Api
@app.route("/api/products", methods=["GET", "POST"])
def products_collection():
    conn = get_db()
    if request.method == "GET":
        rows = [dict(r) for r in conn.execute("SELECT * FROM products ORDER BY name ASC").fetchall()]
        conn.close()
        return jsonify(rows)

    data = request.get_json(silent=True) or {}
    prod_id = data.get("id") or f"p_{int(time.time() * 1000)}"
    sku = (data.get("sku") or "").strip().upper()
    barcode = (data.get("barcode") or f"890{int(time.time()) % 10000000}").strip()
    name = (data.get("name") or "").strip()
    if not sku or not name:
        conn.close()
        return jsonify({"error": "SKU and product name are required"}), 400

    try:
        conn.execute(
            """INSERT INTO products
            (id, sku, barcode, name, category, supplier_id, cost_price, selling_price, gst_rate, stock_qty, reorder_level, unit, batch_no, expiry_date)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                prod_id,
                sku,
                barcode,
                name,
                data.get("category", "Groceries"),
                data.get("supplier_id") or None,
                float(data.get("cost_price", 0)),
                float(data.get("selling_price", 0)),
                float(data.get("gst_rate", 0)),
                int(data.get("stock_qty", 0)),
                int(data.get("reorder_level", 8)),
                data.get("unit", "pack"),
                data.get("batch_no", "B26-NEW"),
                data.get("expiry_date") or None,
            ),
        )
        if int(data.get("stock_qty", 0)) > 0:
            conn.execute(
                """INSERT INTO stock_movements
                (product_id, sku, product_name, movement_type, qty_change, balance_after, reference_id, actor, notes)
                VALUES (?, ?, ?, 'RESTOCK', ?, ?, 'INIT', ?, 'Initial stock added')""",
                (prod_id, sku, name, int(data.get("stock_qty", 0)), int(data.get("stock_qty", 0)), data.get("actor", "Admin")),
            )
        conn.commit()
        created = dict(conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone())
        conn.close()
        return jsonify(created), 201
    except sqlite3.IntegrityError as exc:
        conn.close()
        return jsonify({"error": f"Duplicate SKU or Barcode: {exc}"}), 409


@app.route("/api/products/<prod_id>", methods=["PUT", "DELETE"])
def product_item(prod_id: str):
    conn = get_db()
    existing = conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone()
    if not existing:
        conn.close()
        return jsonify({"error": "Product not found"}), 404

    if request.method == "DELETE":
        conn.execute("DELETE FROM products WHERE id = ?", (prod_id,))
        conn.commit()
        conn.close()
        return jsonify({"deleted": prod_id})

    data = request.get_json(silent=True) or {}
    new_stock = int(data.get("stock_qty", existing["stock_qty"]))
    delta = new_stock - existing["stock_qty"]

    conn.execute(
        """UPDATE products SET
        sku=?, barcode=?, name=?, category=?, supplier_id=?, cost_price=?, selling_price=?,
        gst_rate=?, stock_qty=?, reorder_level=?, unit=?, batch_no=?, expiry_date=?, updated_at=datetime('now')
        WHERE id=?""",
        (
            (data.get("sku") or existing["sku"]).strip().upper(),
            (data.get("barcode") or existing["barcode"]).strip(),
            (data.get("name") or existing["name"]).strip(),
            data.get("category", existing["category"]),
            data.get("supplier_id", existing["supplier_id"]),
            float(data.get("cost_price", existing["cost_price"])),
            float(data.get("selling_price", existing["selling_price"])),
            float(data.get("gst_rate", existing["gst_rate"])),
            new_stock,
            int(data.get("reorder_level", existing["reorder_level"])),
            data.get("unit", existing["unit"]),
            data.get("batch_no", existing["batch_no"]),
            data.get("expiry_date", existing["expiry_date"]),
            prod_id,
        ),
    )
    if delta != 0:
        conn.execute(
            """INSERT INTO stock_movements
            (product_id, sku, product_name, movement_type, qty_change, balance_after, reference_id, actor, notes)
            VALUES (?, ?, ?, 'ADJUSTMENT', ?, ?, 'MANUAL', ?, 'Edited stock quantity')""",
            (prod_id, existing["sku"], data.get("name", existing["name"]), delta, new_stock, data.get("actor", "Admin")),
        )
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone())
    conn.close()
    return jsonify(updated)


@app.route("/api/products/<prod_id>/restock", methods=["POST"])
def restock_product(prod_id: str):
    data = request.get_json(silent=True) or {}
    qty = int(data.get("qty", 10))
    if qty <= 0:
        return jsonify({"error": "Restock quantity must be positive"}), 400
    conn = get_db()
    prod = conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone()
    if not prod:
        conn.close()
        return jsonify({"error": "Product not found"}), 404

    new_stock = prod["stock_qty"] + qty
    po_ref = data.get("po_ref") or f"PO-2026-{int(time.time()) % 10000}"
    conn.execute("UPDATE products SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?", (new_stock, prod_id))
    conn.execute(
        """INSERT INTO stock_movements
        (product_id, sku, product_name, movement_type, qty_change, balance_after, reference_id, actor, notes)
        VALUES (?, ?, ?, 'RESTOCK', ?, ?, ?, ?, ?)""",
        (prod_id, prod["sku"], prod["name"], qty, new_stock, po_ref, data.get("actor", "Admin"), data.get("notes", "Purchase Order Restock")),
    )
    conn.commit()
    updated = dict(conn.execute("SELECT * FROM products WHERE id = ?", (prod_id,)).fetchone())
    conn.close()
    return jsonify(updated)


# Customers & Suppliers
@app.route("/api/customers", methods=["POST"])
def create_customer():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    phone = (data.get("phone") or "").strip()
    if not name or not phone:
        return jsonify({"error": "Name and phone are required"}), 400
    cust_id = f"c_{int(time.time() * 1000)}"
    conn = get_db()
    try:
        conn.execute(
            "INSERT INTO customers (id, name, phone, email, loyalty_points, total_spent, visits) VALUES (?, ?, ?, ?, 0, 0, 0)",
            (cust_id, name, phone, (data.get("email") or "").strip()),
        )
        conn.commit()
        created = dict(conn.execute("SELECT * FROM customers WHERE id = ?", (cust_id,)).fetchone())
        conn.close()
        return jsonify(created), 201
    except sqlite3.IntegrityError:
        conn.close()
        return jsonify({"error": "Customer with this phone number already exists"}), 409


@app.route("/api/suppliers", methods=["POST"])
def create_supplier():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    contact = (data.get("contact_person") or "").strip()
    phone = (data.get("phone") or "").strip()
    if not name or not phone:
        return jsonify({"error": "Supplier name and phone are required"}), 400
    sup_id = f"sup_{int(time.time() * 1000)}"
    conn = get_db()
    conn.execute(
        "INSERT INTO suppliers (id, name, contact_person, phone, gstin, category, city) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (sup_id, name, contact or "Manager", phone, data.get("gstin", ""), data.get("category", "General"), data.get("city", "Indore")),
    )
    conn.commit()
    created = dict(conn.execute("SELECT * FROM suppliers WHERE id = ?", (sup_id,)).fetchone())
    conn.close()
    return jsonify(created), 201


# Billing & Refunds Api
@app.route("/api/bills", methods=["POST"])
def create_bill():
    data = request.get_json(silent=True) or {}
    items = data.get("items") or []
    if not items:
        return jsonify({"error": "Bill must contain at least one item"}), 400

    conn = get_db()
    try:
        subtotal = 0.0
        raw_gst = 0.0
        total_cost = 0.0
        resolved_items = []

        for item in items:
            prod = conn.execute("SELECT * FROM products WHERE id = ?", (item["product_id"],)).fetchone()
            qty = int(item.get("qty", 0))
            if not prod or qty <= 0 or prod["stock_qty"] < qty:
                conn.close()
                return jsonify({"error": f"Insufficient stock for product {item.get('product_id')}"}), 400
            line_total = prod["selling_price"] * qty
            subtotal += line_total
            raw_gst += line_total * (prod["gst_rate"] / 100.0)
            total_cost += prod["cost_price"] * qty
            resolved_items.append((prod, qty, line_total))

        disc_pct = max(0.0, min(50.0, float(data.get("discount_pct", 0))))
        loyalty_redeemed = max(0, int(data.get("loyalty_redeemed", 0)))
        customer_id = data.get("customer_id") or None
        if customer_id:
            cust = conn.execute("SELECT * FROM customers WHERE id = ?", (customer_id,)).fetchone()
            if cust:
                loyalty_redeemed = min(loyalty_redeemed, cust["loyalty_points"])
            else:
                customer_id = None
                loyalty_redeemed = 0
        else:
            loyalty_redeemed = 0

        discount_amt = round(subtotal * (disc_pct / 100.0) + loyalty_redeemed, 2)
        taxable_ratio = max(0.0, (subtotal - discount_amt) / subtotal) if subtotal > 0 else 0.0
        gst_amt = round(raw_gst * taxable_ratio, 2)
        grand_total = round(max(0.0, subtotal - discount_amt + gst_amt), 2)
        gross_profit = round((subtotal - discount_amt) - total_cost, 2)

        bill_count = conn.execute("SELECT COUNT(*) FROM bills").fetchone()[0]
        invoice_no = f"INV-2026-{1001 + bill_count}"
        now_iso = datetime.now().isoformat(timespec="seconds")

        conn.execute(
            """INSERT INTO bills
            (invoice_no, created_at, customer_id, customer_name, customer_phone, cashier_name, payment_mode,
             discount_pct, loyalty_redeemed, subtotal, discount_amt, gst_amt, grand_total, total_cost, gross_profit, status)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PAID')""",
            (
                invoice_no,
                now_iso,
                customer_id,
                data.get("customer_name") or "Walk-in Customer",
                data.get("customer_phone") or "",
                data.get("cashier_name") or "Admin",
                data.get("payment_mode") or "UPI",
                disc_pct,
                loyalty_redeemed,
                round(subtotal, 2),
                discount_amt,
                gst_amt,
                grand_total,
                round(total_cost, 2),
                gross_profit,
            ),
        )

        for prod, qty, line_total in resolved_items:
            new_stock = prod["stock_qty"] - qty
            conn.execute("UPDATE products SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?", (new_stock, prod["id"]))
            conn.execute(
                """INSERT INTO bill_items
                (invoice_no, product_id, sku, product_name, category, qty, cost_price, unit_price, gst_rate, line_total)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                (invoice_no, prod["id"], prod["sku"], prod["name"], prod["category"], qty, prod["cost_price"], prod["selling_price"], prod["gst_rate"], round(line_total, 2)),
            )
            conn.execute(
                """INSERT INTO stock_movements
                (created_at, product_id, sku, product_name, movement_type, qty_change, balance_after, reference_id, actor, notes)
                VALUES (?, ?, ?, ?, 'SALE', ?, ?, ?, ?, 'POS Checkout')""",
                (now_iso, prod["id"], prod["sku"], prod["name"], -qty, new_stock, invoice_no, data.get("cashier_name") or "Admin"),
            )

        if customer_id:
            earned_pts = int(grand_total // 100)
            conn.execute(
                "UPDATE customers SET loyalty_points = loyalty_points - ? + ?, total_spent = total_spent + ?, visits = visits + 1 WHERE id = ?",
                (loyalty_redeemed, earned_pts, grand_total, customer_id),
            )

        conn.commit()
        bill_row = dict(conn.execute("SELECT * FROM bills WHERE invoice_no = ?", (invoice_no,)).fetchone())
        bill_row["items"] = [dict(r) for r in conn.execute("SELECT * FROM bill_items WHERE invoice_no = ?", (invoice_no,)).fetchall()]
        conn.close()
        return jsonify(bill_row), 201
    except Exception as exc:
        conn.rollback()
        conn.close()
        return jsonify({"error": str(exc)}), 500


@app.route("/api/bills/<invoice_no>/refund", methods=["POST"])
def refund_bill(invoice_no: str):
    data = request.get_json(silent=True) or {}
    conn = get_db()
    bill = conn.execute("SELECT * FROM bills WHERE invoice_no = ?", (invoice_no,)).fetchone()
    if not bill:
        conn.close()
        return jsonify({"error": "Invoice not found"}), 404
    if bill["status"] == "REFUNDED":
        conn.close()
        return jsonify({"error": "Invoice already refunded"}), 400

    items = conn.execute("SELECT * FROM bill_items WHERE invoice_no = ?", (invoice_no,)).fetchall()
    now_iso = datetime.now().isoformat(timespec="seconds")
    for item in items:
        prod = conn.execute("SELECT * FROM products WHERE id = ?", (item["product_id"],)).fetchone()
        if prod:
            new_stock = prod["stock_qty"] + item["qty"]
            conn.execute("UPDATE products SET stock_qty = ?, updated_at = datetime('now') WHERE id = ?", (new_stock, prod["id"]))
            conn.execute(
                """INSERT INTO stock_movements
                (created_at, product_id, sku, product_name, movement_type, qty_change, balance_after, reference_id, actor, notes)
                VALUES (?, ?, ?, ?, 'RETURN', ?, ?, ?, ?, 'Customer Refund')""",
                (now_iso, prod["id"], prod["sku"], prod["name"], item["qty"], new_stock, invoice_no, data.get("actor", "Admin")),
            )

    conn.execute("UPDATE bills SET status = 'REFUNDED' WHERE invoice_no = ?", (invoice_no,))
    conn.commit()
    conn.close()
    return jsonify({"invoice_no": invoice_no, "status": "REFUNDED"})


@app.route("/api/reset", methods=["POST"])
def reset_demo():
    init_db(force_reset=True)
    return jsonify({"status": "reset_complete"})


# Csv Export Endpoints
@app.route("/api/export/inventory.csv", methods=["GET"])
def export_inventory_csv():
    conn = get_db()
    rows = conn.execute("SELECT sku, barcode, name, category, cost_price, selling_price, gst_rate, stock_qty, reorder_level, unit, expiry_date FROM products ORDER BY name").fetchall()
    conn.close()
    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["SKU", "Barcode", "Product Name", "Category", "Cost Price", "Selling Price", "GST %", "Stock Qty", "Reorder Level", "Unit", "Expiry Date"])
    for r in rows:
        writer.writerow(list(r))
    return Response(output.getvalue(), mimetype="text/csv", headers={"Content-Disposition": "attachment; filename=retailpro_inventory.csv"})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 5000))
    host = "0.0.0.0" if os.environ.get("PORT") else "127.0.0.1"
    debug = not os.environ.get("PORT")
    print(f"Starting Retail Store POS server at http://{host}:{port}")
    app.run(host=host, port=port, debug=debug)