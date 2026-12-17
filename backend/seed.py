"""Database initializer and seed script for Retail Store POS."""

import hashlib
import os
import sqlite3

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, "retailpro.db")
SCHEMA_PATH = os.path.join(BASE_DIR, "schema.sql")


def hash_password(raw_password: str) -> str:
    return hashlib.sha256(raw_password.encode("utf-8")).hexdigest()


def init_db(force_reset: bool = False) -> None:
    if force_reset and os.path.exists(DB_PATH):
        os.remove(DB_PATH)

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    with open(SCHEMA_PATH, "r", encoding="utf-8") as f:
        conn.executescript(f.read())

    # Check if already seeded
    existing_products = conn.execute("SELECT COUNT(*) FROM products").fetchone()[0]
    if existing_products > 0 and not force_reset:
        conn.close()
        return

    users = [
        ("admin", hash_password("admin123"), "Store Manager (Admin)", "admin"),
        ("cashier", hash_password("cashier123"), "Counter 1 (Cashier)", "cashier"),
    ]
    conn.executemany(
        "INSERT OR IGNORE INTO users (username, password_hash, full_name, role) VALUES (?, ?, ?, ?)",
        users,
    )

    suppliers = [
        ("sup1", "Malwa Agro Distributors", "Rajesh Patidar", "9826044100", "23AABCM1234D1Z5", "Groceries", "Indore"),
        ("sup2", "Amul MP Dairy Hub", "Suresh Patel", "9893055200", "23AABCA9876E1Z2", "Dairy", "Indore"),
        ("sup3", "ITC & Nestle Wholesale Co.", "Vikram Joshi", "9827066300", "23AABCI4567F1Z8", "Beverages & Snacks", "Dhar"),
        ("sup4", "HUL Personal & Home Care", "Neha Kulkarni", "9977077400", "23AABCH7654G1Z1", "Personal & Household", "Indore"),
    ]
    conn.executemany(
        "INSERT OR IGNORE INTO suppliers (id, name, contact_person, phone, gstin, category, city) VALUES (?, ?, ?, ?, ?, ?, ?)",
        suppliers,
    )

    products = [
        ("p1", "GRO-101", "8901001001", "India Gate Basmati Rice 5kg", "Groceries", "sup1", 435, 540, 5, 18, 6, "bag", "B26-09", "2027-08-15"),
        ("p2", "GRO-102", "8901001002", "Tata Salt Vacuum Evaporated 1kg", "Groceries", "sup1", 21, 28, 0, 42, 12, "pack", "B26-11", "2027-11-30"),
        ("p3", "GRO-103", "8901001003", "Fortune Sunlite Refined Oil 1L", "Groceries", "sup1", 118, 145, 5, 5, 10, "pouch", "B26-08", "2027-02-20"),
        ("p4", "GRO-104", "8901001004", "Aashirvaad Whole Wheat Atta 5kg", "Groceries", "sup1", 198, 245, 5, 14, 6, "bag", "B26-10", "2027-01-12"),
        ("p5", "DAI-201", "8901002001", "Amul Pasteurised Butter 500g", "Dairy", "sup2", 242, 285, 12, 4, 8, "pack", "D26-12", "2027-01-05"),
        ("p6", "DAI-202", "8901002002", "Amul Taaza Toned Milk 1L", "Dairy", "sup2", 62, 74, 0, 22, 10, "carton", "D26-12", "2027-01-10"),
        ("p7", "BEV-301", "8901003001", "Nescafe Classic Coffee 100g", "Beverages", "sup3", 252, 320, 18, 11, 5, "jar", "N26-07", "2027-09-01"),
        ("p8", "BEV-302", "8901003002", "Real Mixed Fruit Juice 1L", "Beverages", "sup3", 96, 125, 12, 19, 8, "pack", "R26-10", "2027-04-18"),
        ("p9", "SNK-401", "8901004001", "Maggi 2-Minute Noodles 6-Pack", "Snacks", "sup3", 68, 84, 12, 3, 10, "pack", "M26-11", "2027-05-25"),
        ("p10", "SNK-402", "8901004002", "Haldiram Aloo Bhujia 400g", "Snacks", "sup3", 85, 110, 12, 26, 8, "pack", "H26-11", "2027-03-14"),
        ("p11", "SNK-403", "8901004003", "Britannia Good Day Cashew 200g", "Snacks", "sup3", 34, 45, 18, 34, 10, "pack", "G26-12", "2027-06-30"),
        ("p12", "PER-501", "8901005001", "Dove Cream Beauty Bar (Pack of 3)", "Personal Care", "sup4", 152, 198, 18, 15, 6, "pack", "U26-09", "2028-02-01"),
        ("p13", "PER-502", "8901005002", "Colgate MaxFresh Toothpaste 150g", "Personal Care", "sup4", 88, 115, 18, 0, 8, "tube", "C26-08", "2027-10-15"),
        ("p14", "HOU-601", "8901006001", "Surf Excel Easy Wash 1kg", "Household", "sup4", 106, 138, 18, 16, 6, "pack", "S26-10", "2028-04-01"),
    ]
    conn.executemany(
        """INSERT OR IGNORE INTO products
        (id, sku, barcode, name, category, supplier_id, cost_price, selling_price, gst_rate, stock_qty, reorder_level, unit, batch_no, expiry_date)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        products,
    )

    customers = [
        ("c1", "Rahul Verma", "9826012345", "rahul.verma@example.com", 145, 4820.0, 5),
        ("c2", "Priya Sharma", "9893145678", "priya.sharma@example.com", 90, 2940.0, 3),
        ("c3", "Ankit Jain", "9827099887", "ankit.jain@example.com", 210, 7150.0, 8),
    ]
    conn.executemany(
        "INSERT OR IGNORE INTO customers (id, name, phone, email, loyalty_points, total_spent, visits) VALUES (?, ?, ?, ?, ?, ?, ?)",
        customers,
    )

    sample_bills = [
        ("INV-2026-1001", "2026-12-15T18:20:00", "c1", "Rahul Verma", "9826012345", "Admin", "UPI", 5, 0, 935.0, 46.75, 70.68, 958.93, 762.0, 126.25, "PAID"),
        ("INV-2026-1002", "2026-12-16T11:40:00", "c2", "Priya Sharma", "9893145678", "Admin", "Card", 0, 0, 656.0, 0.0, 118.08, 774.08, 510.0, 146.0, "PAID"),
        ("INV-2026-1003", "2026-12-17T10:15:00", "c3", "Ankit Jain", "9827099887", "Cashier", "Cash", 0, 20, 669.0, 20.0, 46.50, 695.50, 535.0, 114.0, "PAID"),
    ]
    conn.executemany(
        """INSERT OR IGNORE INTO bills
        (invoice_no, created_at, customer_id, customer_name, customer_phone, cashier_name, payment_mode, discount_pct, loyalty_redeemed, subtotal, discount_amt, gst_amt, grand_total, total_cost, gross_profit, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        sample_bills,
    )

    sample_items = [
        ("INV-2026-1001", "p1", "GRO-101", "India Gate Basmati Rice 5kg", "Groceries", 1, 435, 540, 5, 540),
        ("INV-2026-1001", "p5", "DAI-201", "Amul Pasteurised Butter 500g", "Dairy", 1, 242, 285, 12, 285),
        ("INV-2026-1001", "p10", "SNK-402", "Haldiram Aloo Bhujia 400g", "Snacks", 1, 85, 110, 12, 110),
        ("INV-2026-1002", "p7", "BEV-301", "Nescafe Classic Coffee 100g", "Beverages", 1, 252, 320, 18, 320),
        ("INV-2026-1002", "p12", "PER-501", "Dove Cream Beauty Bar (Pack of 3)", "Personal Care", 1, 152, 198, 18, 198),
        ("INV-2026-1002", "p14", "HOU-601", "Surf Excel Easy Wash 1kg", "Household", 1, 106, 138, 18, 138),
        ("INV-2026-1003", "p4", "GRO-104", "Aashirvaad Whole Wheat Atta 5kg", "Groceries", 2, 198, 245, 5, 490),
        ("INV-2026-1003", "p9", "SNK-401", "Maggi 2-Minute Noodles 6-Pack", "Snacks", 1, 68, 84, 12, 84),
        ("INV-2026-1003", "p11", "SNK-403", "Britannia Good Day Cashew 200g", "Snacks", 2, 34, 45, 18, 90),
    ]
    conn.executemany(
        """INSERT INTO bill_items
        (invoice_no, product_id, sku, product_name, category, qty, cost_price, unit_price, gst_rate, line_total)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        sample_items,
    )

    movements = [
        ("2026-12-15T18:20:00", "p1", "GRO-101", "India Gate Basmati Rice 5kg", "SALE", -1, 18, "INV-2026-1001", "Admin", "POS Billing"),
        ("2026-12-16T09:30:00", "p2", "GRO-102", "Tata Salt Vacuum Evaporated 1kg", "RESTOCK", 20, 42, "PO-2026-041", "Admin", "Supplier: Malwa Agro"),
        ("2026-12-17T10:15:00", "p9", "SNK-401", "Maggi 2-Minute Noodles 6-Pack", "SALE", -1, 3, "INV-2026-1003", "Cashier", "POS Billing"),
    ]
    conn.executemany(
        """INSERT INTO stock_movements
        (created_at, product_id, sku, product_name, movement_type, qty_change, balance_after, reference_id, actor, notes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        movements,
    )

    conn.commit()
    conn.close()
    print(f"Database initialized and seeded at {DB_PATH}")


if __name__ == "__main__":
    init_db(force_reset=False)
