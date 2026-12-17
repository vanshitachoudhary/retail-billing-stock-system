/**
 * Retail Store POS - API and localStorage helper
 * Connects to Python Flask + SQLite REST API (/api/*) when served by backend,
 * and falls back to localStorage when opened without the server.
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'retail_store_pos_db_v2';

  const SEED_DATA = {
    suppliers: [
      { id: 'sup1', name: 'Malwa Agro Distributors', contact_person: 'Rajesh Patidar', phone: '9826044100', gstin: '23AABCM1234D1Z5', category: 'Groceries', city: 'Indore' },
      { id: 'sup2', name: 'Amul MP Dairy Hub', contact_person: 'Suresh Patel', phone: '9893055200', gstin: '23AABCA9876E1Z2', category: 'Dairy', city: 'Indore' },
      { id: 'sup3', name: 'ITC & Nestle Wholesale Co.', contact_person: 'Vikram Joshi', phone: '9827066300', gstin: '23AABCI4567F1Z8', category: 'Beverages & Snacks', city: 'Dhar' },
      { id: 'sup4', name: 'HUL Personal & Home Care', contact_person: 'Neha Kulkarni', phone: '9977077400', gstin: '23AABCH7654G1Z1', category: 'Personal & Household', city: 'Indore' }
    ],
    products: [
      { id: 'p1', sku: 'GRO-101', barcode: '8901001001', name: 'India Gate Basmati Rice 5kg', category: 'Groceries', supplier_id: 'sup1', cost_price: 435, selling_price: 540, gst_rate: 5, stock_qty: 18, reorder_level: 6, unit: 'bag', batch_no: 'B26-09', expiry_date: '2027-08-15' },
      { id: 'p2', sku: 'GRO-102', barcode: '8901001002', name: 'Tata Salt Vacuum Evaporated 1kg', category: 'Groceries', supplier_id: 'sup1', cost_price: 21, selling_price: 28, gst_rate: 0, stock_qty: 42, reorder_level: 12, unit: 'pack', batch_no: 'B26-11', expiry_date: '2027-11-30' },
      { id: 'p3', sku: 'GRO-103', barcode: '8901001003', name: 'Fortune Sunlite Refined Oil 1L', category: 'Groceries', supplier_id: 'sup1', cost_price: 118, selling_price: 145, gst_rate: 5, stock_qty: 5, reorder_level: 10, unit: 'pouch', batch_no: 'B26-08', expiry_date: '2027-02-20' },
      { id: 'p4', sku: 'GRO-104', barcode: '8901001004', name: 'Aashirvaad Whole Wheat Atta 5kg', category: 'Groceries', supplier_id: 'sup1', cost_price: 198, selling_price: 245, gst_rate: 5, stock_qty: 14, reorder_level: 6, unit: 'bag', batch_no: 'B26-10', expiry_date: '2027-01-12' },
      { id: 'p5', sku: 'DAI-201', barcode: '8901002001', name: 'Amul Pasteurised Butter 500g', category: 'Dairy', supplier_id: 'sup2', cost_price: 242, selling_price: 285, gst_rate: 12, stock_qty: 4, reorder_level: 8, unit: 'pack', batch_no: 'D26-12', expiry_date: '2027-01-05' },
      { id: 'p6', sku: 'DAI-202', barcode: '8901002002', name: 'Amul Taaza Toned Milk 1L', category: 'Dairy', supplier_id: 'sup2', cost_price: 62, selling_price: 74, gst_rate: 0, stock_qty: 22, reorder_level: 10, unit: 'carton', batch_no: 'D26-12', expiry_date: '2027-01-10' },
      { id: 'p7', sku: 'BEV-301', barcode: '8901003001', name: 'Nescafe Classic Coffee 100g', category: 'Beverages', supplier_id: 'sup3', cost_price: 252, selling_price: 320, gst_rate: 18, stock_qty: 11, reorder_level: 5, unit: 'jar', batch_no: 'N26-07', expiry_date: '2027-09-01' },
      { id: 'p8', sku: 'BEV-302', barcode: '8901003002', name: 'Real Mixed Fruit Juice 1L', category: 'Beverages', supplier_id: 'sup3', cost_price: 96, selling_price: 125, gst_rate: 12, stock_qty: 19, reorder_level: 8, unit: 'pack', batch_no: 'R26-10', expiry_date: '2027-04-18' },
      { id: 'p9', sku: 'SNK-401', barcode: '8901004001', name: 'Maggi 2-Minute Noodles 6-Pack', category: 'Snacks', supplier_id: 'sup3', cost_price: 68, selling_price: 84, gst_rate: 12, stock_qty: 3, reorder_level: 10, unit: 'pack', batch_no: 'M26-11', expiry_date: '2027-05-25' },
      { id: 'p10', sku: 'SNK-402', barcode: '8901004002', name: 'Haldiram Aloo Bhujia 400g', category: 'Snacks', supplier_id: 'sup3', cost_price: 85, selling_price: 110, gst_rate: 12, stock_qty: 26, reorder_level: 8, unit: 'pack', batch_no: 'H26-11', expiry_date: '2027-03-14' },
      { id: 'p11', sku: 'SNK-403', barcode: '8901004003', name: 'Britannia Good Day Cashew 200g', category: 'Snacks', supplier_id: 'sup3', cost_price: 34, selling_price: 45, gst_rate: 18, stock_qty: 34, reorder_level: 10, unit: 'pack', batch_no: 'G26-12', expiry_date: '2027-06-30' },
      { id: 'p12', sku: 'PER-501', barcode: '8901005001', name: 'Dove Cream Beauty Bar (Pack of 3)', category: 'Personal Care', supplier_id: 'sup4', cost_price: 152, selling_price: 198, gst_rate: 18, stock_qty: 15, reorder_level: 6, unit: 'pack', batch_no: 'U26-09', expiry_date: '2028-02-01' },
      { id: 'p13', sku: 'PER-502', barcode: '8901005002', name: 'Colgate MaxFresh Toothpaste 150g', category: 'Personal Care', supplier_id: 'sup4', cost_price: 88, selling_price: 115, gst_rate: 18, stock_qty: 0, reorder_level: 8, unit: 'tube', batch_no: 'C26-08', expiry_date: '2027-10-15' },
      { id: 'p14', sku: 'HOU-601', barcode: '8901006001', name: 'Surf Excel Easy Wash 1kg', category: 'Household', supplier_id: 'sup4', cost_price: 106, selling_price: 138, gst_rate: 18, stock_qty: 16, reorder_level: 6, unit: 'pack', batch_no: 'S26-10', expiry_date: '2028-04-01' }
    ],
    customers: [
      { id: 'c1', name: 'Rahul Verma', phone: '9826012345', email: 'rahul.verma@example.com', loyalty_points: 145, total_spent: 4820, visits: 5 },
      { id: 'c2', name: 'Priya Sharma', phone: '9893145678', email: 'priya.sharma@example.com', loyalty_points: 90, total_spent: 2940, visits: 3 },
      { id: 'c3', name: 'Ankit Jain', phone: '9827099887', email: 'ankit.jain@example.com', loyalty_points: 210, total_spent: 7150, visits: 8 }
    ],
    bills: [
      {
        invoice_no: 'INV-2026-1001', created_at: '2026-12-13T18:20:00', customer_id: 'c1', customer_name: 'Rahul Verma',
        customer_phone: '9826012345', cashier_name: 'Admin', payment_mode: 'UPI', discount_pct: 5, loyalty_redeemed: 0,
        subtotal: 935, discount_amt: 46.75, gst_amt: 70.68, grand_total: 958.93, total_cost: 762, gross_profit: 126.25, status: 'PAID',
        items: [
          { product_id: 'p1', sku: 'GRO-101', product_name: 'India Gate Basmati Rice 5kg', category: 'Groceries', qty: 1, cost_price: 435, unit_price: 540, gst_rate: 5, line_total: 540 },
          { product_id: 'p5', sku: 'DAI-201', product_name: 'Amul Pasteurised Butter 500g', category: 'Dairy', qty: 1, cost_price: 242, unit_price: 285, gst_rate: 12, line_total: 285 },
          { product_id: 'p10', sku: 'SNK-402', product_name: 'Haldiram Aloo Bhujia 400g', category: 'Snacks', qty: 1, cost_price: 85, unit_price: 110, gst_rate: 12, line_total: 110 }
        ]
      },
      {
        invoice_no: 'INV-2026-1002', created_at: '2026-12-15T11:40:00', customer_id: 'c2', customer_name: 'Priya Sharma',
        customer_phone: '9893145678', cashier_name: 'Admin', payment_mode: 'Card', discount_pct: 0, loyalty_redeemed: 0,
        subtotal: 656, discount_amt: 0, gst_amt: 118.08, grand_total: 774.08, total_cost: 510, gross_profit: 146, status: 'PAID',
        items: [
          { product_id: 'p7', sku: 'BEV-301', product_name: 'Nescafe Classic Coffee 100g', category: 'Beverages', qty: 1, cost_price: 252, unit_price: 320, gst_rate: 18, line_total: 320 },
          { product_id: 'p12', sku: 'PER-501', product_name: 'Dove Cream Beauty Bar (Pack of 3)', category: 'Personal Care', qty: 1, cost_price: 152, unit_price: 198, gst_rate: 18, line_total: 198 },
          { product_id: 'p14', sku: 'HOU-601', product_name: 'Surf Excel Easy Wash 1kg', category: 'Household', qty: 1, cost_price: 106, unit_price: 138, gst_rate: 18, line_total: 138 }
        ]
      },
      {
        invoice_no: 'INV-2026-1003', created_at: '2026-12-16T16:15:00', customer_id: 'c3', customer_name: 'Ankit Jain',
        customer_phone: '9827099887', cashier_name: 'Cashier', payment_mode: 'Cash', discount_pct: 0, loyalty_redeemed: 20,
        subtotal: 664, discount_amt: 20, gst_amt: 49.02, grand_total: 693.02, total_cost: 532, gross_profit: 112, status: 'PAID',
        items: [
          { product_id: 'p4', sku: 'GRO-104', product_name: 'Aashirvaad Whole Wheat Atta 5kg', category: 'Groceries', qty: 2, cost_price: 198, unit_price: 245, gst_rate: 5, line_total: 490 },
          { product_id: 'p9', sku: 'SNK-401', product_name: 'Maggi 2-Minute Noodles 6-Pack', category: 'Snacks', qty: 1, cost_price: 68, unit_price: 84, gst_rate: 12, line_total: 84 },
          { product_id: 'p11', sku: 'SNK-403', product_name: 'Britannia Good Day Cashew 200g', category: 'Snacks', qty: 2, cost_price: 34, unit_price: 45, gst_rate: 18, line_total: 90 }
        ]
      },
      {
        invoice_no: 'INV-2026-1004', created_at: '2026-12-17T10:35:00', customer_id: null, customer_name: 'Walk-in Customer',
        customer_phone: '', cashier_name: 'Admin', payment_mode: 'UPI', discount_pct: 0, loyalty_redeemed: 0,
        subtotal: 493, discount_amt: 0, gst_amt: 33.48, grand_total: 526.48, total_cost: 392, gross_profit: 101, status: 'PAID',
        items: [
          { product_id: 'p6', sku: 'DAI-202', product_name: 'Amul Taaza Toned Milk 1L', category: 'Dairy', qty: 3, cost_price: 62, unit_price: 74, gst_rate: 0, line_total: 222 },
          { product_id: 'p8', sku: 'BEV-302', product_name: 'Real Mixed Fruit Juice 1L', category: 'Beverages', qty: 2, cost_price: 96, unit_price: 125, gst_rate: 12, line_total: 250 },
          { product_id: 'p2', sku: 'GRO-102', product_name: 'Tata Salt Vacuum Evaporated 1kg', category: 'Groceries', qty: 1, cost_price: 21, unit_price: 28, gst_rate: 0, line_total: 28 }
        ]
      }
    ],
    movements: [
      { id: 3, created_at: '2026-12-17T10:35:00', product_id: 'p8', sku: 'BEV-302', product_name: 'Real Mixed Fruit Juice 1L', movement_type: 'SALE', qty_change: -2, balance_after: 19, reference_id: 'INV-2026-1004', actor: 'Admin', notes: 'POS Checkout' },
      { id: 2, created_at: '2026-12-16T09:30:00', product_id: 'p2', sku: 'GRO-102', product_name: 'Tata Salt Vacuum Evaporated 1kg', movement_type: 'RESTOCK', qty_change: 20, balance_after: 42, reference_id: 'PO-2026-041', actor: 'Admin', notes: 'Supplier: Malwa Agro' },
      { id: 1, created_at: '2026-12-15T11:40:00', product_id: 'p7', sku: 'BEV-301', product_name: 'Nescafe Classic Coffee 100g', movement_type: 'SALE', qty_change: -1, balance_after: 11, reference_id: 'INV-2026-1002', actor: 'Admin', notes: 'POS Checkout' }
    ]
  };

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function loadLocalDB() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.products)) return parsed;
      }
    } catch (e) {
      // ignore storage errors
    }
    return clone(SEED_DATA);
  }

  function saveLocalDB(db) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {
      // ignore storage errors
    }
  }

  let useBackend = false;

  async function apiFetch(path, options) {
    const res = await fetch(path, Object.assign({ headers: { 'Content-Type': 'application/json' } }, options || {}));
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Request failed');
    return data;
  }

  const RetailAPI = {
    mode: 'local',

    async bootstrap() {
      const allowBackend = !global.RETAILPRO_STANDALONE_PREVIEW &&
        (global.location.protocol === 'http:' || global.location.protocol === 'https:');
      if (allowBackend) {
        try {
          await apiFetch('/api/health');
          useBackend = true;
          this.mode = 'flask-sqlite';
          return await apiFetch('/api/bootstrap');
        } catch (e) {
          useBackend = false;
        }
      }
      this.mode = 'local';
      return loadLocalDB();
    },

    async login(username, password) {
      if (useBackend) {
        return await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ username, password })
        });
      }
      const u = (username || '').trim().toLowerCase();
      if (u === 'admin' && password === 'admin123') {
        return { user: { id: 1, username: 'admin', fullName: 'Store Manager (Admin)', role: 'admin' } };
      }
      if (u === 'cashier' && password === 'cashier123') {
        return { user: { id: 2, username: 'cashier', fullName: 'Counter 1 (Cashier)', role: 'cashier' } };
      }
      throw new Error('Invalid credentials (try admin/admin123 or cashier/cashier123)');
    },

    async saveProduct(payload, existingId) {
      if (useBackend) {
        if (existingId) {
          await apiFetch(`/api/products/${encodeURIComponent(existingId)}`, { method: 'PUT', body: JSON.stringify(payload) });
        } else {
          await apiFetch('/api/products', { method: 'POST', body: JSON.stringify(payload) });
        }
        return await apiFetch('/api/bootstrap');
      }
      const db = loadLocalDB();
      const now = new Date().toISOString().slice(0, 19);
      if (existingId) {
        const idx = db.products.findIndex(p => p.id === existingId);
        if (idx !== -1) {
          const prevStock = db.products[idx].stock_qty;
          db.products[idx] = Object.assign({}, db.products[idx], payload, { id: existingId });
          const delta = payload.stock_qty - prevStock;
          if (delta !== 0) {
            db.movements.unshift({
              id: Date.now(), created_at: now, product_id: existingId, sku: payload.sku, product_name: payload.name,
              movement_type: 'ADJUSTMENT', qty_change: delta, balance_after: payload.stock_qty,
              reference_id: 'MANUAL', actor: payload.actor || 'Admin', notes: 'Manual stock edit'
            });
          }
        }
      } else {
        const id = 'p_' + Date.now();
        const prod = Object.assign({ id }, payload);
        db.products.unshift(prod);
        if (prod.stock_qty > 0) {
          db.movements.unshift({
            id: Date.now(), created_at: now, product_id: id, sku: prod.sku, product_name: prod.name,
            movement_type: 'RESTOCK', qty_change: prod.stock_qty, balance_after: prod.stock_qty,
            reference_id: 'INIT', actor: payload.actor || 'Admin', notes: 'New SKU added'
          });
        }
      }
      saveLocalDB(db);
      return db;
    },

    async deleteProduct(prodId) {
      if (useBackend) {
        await apiFetch(`/api/products/${encodeURIComponent(prodId)}`, { method: 'DELETE' });
        return await apiFetch('/api/bootstrap');
      }
      const db = loadLocalDB();
      db.products = db.products.filter(p => p.id !== prodId);
      saveLocalDB(db);
      return db;
    },

    async restockProduct(prodId, qty, notes, actor) {
      if (useBackend) {
        await apiFetch(`/api/products/${encodeURIComponent(prodId)}/restock`, {
          method: 'POST',
          body: JSON.stringify({ qty, notes, actor })
        });
        return await apiFetch('/api/bootstrap');
      }
      const db = loadLocalDB();
      const p = db.products.find(x => x.id === prodId);
      if (!p) throw new Error('Product not found');
      p.stock_qty += qty;
      db.movements.unshift({
        id: Date.now(), created_at: new Date().toISOString().slice(0, 19),
        product_id: p.id, sku: p.sku, product_name: p.name, movement_type: 'RESTOCK',
        qty_change: qty, balance_after: p.stock_qty,
        reference_id: 'PO-2026-' + String(Math.floor(100 + Math.random() * 900)),
        actor: actor || 'Admin', notes: notes || 'Purchase Order Restock'
      });
      saveLocalDB(db);
      return db;
    },

    async createBill(payload) {
      if (useBackend) {
        const bill = await apiFetch('/api/bills', { method: 'POST', body: JSON.stringify(payload) });
        const db = await apiFetch('/api/bootstrap');
        return { bill, db };
      }
      const db = loadLocalDB();
      let subtotal = 0;
      let rawGst = 0;
      let totalCost = 0;
      const billItems = [];

      for (const item of payload.items) {
        const prod = db.products.find(p => p.id === item.product_id);
        if (!prod || prod.stock_qty < item.qty) {
          throw new Error(`Insufficient stock for ${prod ? prod.name : item.product_id}`);
        }
        const lineTotal = prod.selling_price * item.qty;
        subtotal += lineTotal;
        rawGst += lineTotal * (prod.gst_rate / 100);
        totalCost += prod.cost_price * item.qty;
        billItems.push({
          product_id: prod.id, sku: prod.sku, product_name: prod.name, category: prod.category,
          qty: item.qty, cost_price: prod.cost_price, unit_price: prod.selling_price,
          gst_rate: prod.gst_rate, line_total: Number(lineTotal.toFixed(2))
        });
      }

      const discPct = Math.max(0, Math.min(50, Number(payload.discount_pct) || 0));
      let loyaltyRedeemed = Math.max(0, Math.floor(Number(payload.loyalty_redeemed) || 0));
      const cust = payload.customer_id ? db.customers.find(c => c.id === payload.customer_id) : null;
      if (cust) {
        loyaltyRedeemed = Math.min(loyaltyRedeemed, cust.loyalty_points);
      } else {
        loyaltyRedeemed = 0;
      }

      const discountAmt = Number((subtotal * (discPct / 100) + loyaltyRedeemed).toFixed(2));
      const taxableRatio = subtotal > 0 ? Math.max(0, (subtotal - discountAmt) / subtotal) : 0;
      const gstAmt = Number((rawGst * taxableRatio).toFixed(2));
      const grandTotal = Number(Math.max(0, subtotal - discountAmt + gstAmt).toFixed(2));
      const grossProfit = Number(((subtotal - discountAmt) - totalCost).toFixed(2));

      const invoiceNo = `INV-2026-${1001 + db.bills.length}`;
      const now = new Date().toISOString().slice(0, 19);

      billItems.forEach((bi, idx) => {
        const prod = db.products.find(p => p.id === bi.product_id);
        prod.stock_qty = Math.max(0, prod.stock_qty - bi.qty);
        db.movements.unshift({
          id: Date.now() + idx, created_at: now, product_id: prod.id, sku: prod.sku,
          product_name: prod.name, movement_type: 'SALE', qty_change: -bi.qty,
          balance_after: prod.stock_qty, reference_id: invoiceNo,
          actor: payload.cashier_name || 'Admin', notes: 'POS Checkout'
        });
      });

      if (cust) {
        const earned = Math.floor(grandTotal / 100);
        cust.loyalty_points = Math.max(0, cust.loyalty_points - loyaltyRedeemed + earned);
        cust.total_spent = Number((cust.total_spent + grandTotal).toFixed(2));
        cust.visits += 1;
      }

      const bill = {
        invoice_no: invoiceNo, created_at: now, customer_id: cust ? cust.id : null,
        customer_name: payload.customer_name || (cust ? cust.name : 'Walk-in Customer'),
        customer_phone: payload.customer_phone || (cust ? cust.phone : ''),
        cashier_name: payload.cashier_name || 'Admin', payment_mode: payload.payment_mode || 'UPI',
        discount_pct: discPct, loyalty_redeemed: loyaltyRedeemed,
        subtotal: Number(subtotal.toFixed(2)), discount_amt: discountAmt, gst_amt: gstAmt,
        grand_total: grandTotal, total_cost: Number(totalCost.toFixed(2)), gross_profit: grossProfit,
        status: 'PAID', items: billItems
      };

      db.bills.unshift(bill);
      saveLocalDB(db);
      return { bill, db };
    },

    async refundBill(invoiceNo, actor) {
      if (useBackend) {
        await apiFetch(`/api/bills/${encodeURIComponent(invoiceNo)}/refund`, {
          method: 'POST',
          body: JSON.stringify({ actor })
        });
        return await apiFetch('/api/bootstrap');
      }
      const db = loadLocalDB();
      const bill = db.bills.find(b => b.invoice_no === invoiceNo);
      if (!bill || bill.status === 'REFUNDED') throw new Error('Invoice cannot be refunded');
      const now = new Date().toISOString().slice(0, 19);
      bill.items.forEach((item, idx) => {
        const prod = db.products.find(p => p.id === item.product_id);
        if (prod) {
          prod.stock_qty += item.qty;
          db.movements.unshift({
            id: Date.now() + idx, created_at: now, product_id: prod.id, sku: prod.sku,
            product_name: prod.name, movement_type: 'RETURN', qty_change: item.qty,
            balance_after: prod.stock_qty, reference_id: invoiceNo,
            actor: actor || 'Admin', notes: 'Customer Refund'
          });
        }
      });
      bill.status = 'REFUNDED';
      saveLocalDB(db);
      return db;
    },

    async addCustomer(payload) {
      if (useBackend) {
        await apiFetch('/api/customers', { method: 'POST', body: JSON.stringify(payload) });
        return await apiFetch('/api/bootstrap');
      }
      const db = loadLocalDB();
      if (db.customers.some(c => c.phone === payload.phone)) {
        throw new Error('Customer phone already exists');
      }
      db.customers.unshift({
        id: 'c_' + Date.now(), name: payload.name, phone: payload.phone,
        email: payload.email || '', loyalty_points: 0, total_spent: 0, visits: 0
      });
      saveLocalDB(db);
      return db;
    },

    async addSupplier(payload) {
      if (useBackend) {
        await apiFetch('/api/suppliers', { method: 'POST', body: JSON.stringify(payload) });
        return await apiFetch('/api/bootstrap');
      }
      const db = loadLocalDB();
      db.suppliers.unshift({
        id: 'sup_' + Date.now(), name: payload.name, contact_person: payload.contact_person || 'Manager',
        phone: payload.phone, gstin: payload.gstin || '', category: payload.category || 'General', city: payload.city || 'Indore'
      });
      saveLocalDB(db);
      return db;
    },

    async resetDemo() {
      if (useBackend) {
        await apiFetch('/api/reset', { method: 'POST' });
        return await apiFetch('/api/bootstrap');
      }
      const fresh = clone(SEED_DATA);
      saveLocalDB(fresh);
      return fresh;
    }
  };

  global.RetailAPI = RetailAPI;
})(window);
