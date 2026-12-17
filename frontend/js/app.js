/**
 * Retail Store POS - Main frontend logic
 */
(function () {
  'use strict';

  const state = {
    activeView: 'pos',
    user: { id: 1, username: 'admin', fullName: 'Store Manager (Admin)', role: 'admin' },
    products: [],
    suppliers: [],
    customers: [],
    bills: [],
    movements: [],
    cart: [],
    heldBills: [],
    selectedCategory: 'All',
    selectedCustomerId: '',
    paymentMode: 'UPI',
    discountPct: 0,
    loyaltyRedeem: 0,
    cashTendered: 0,
    activeInvoice: null,
    invoiceFormat: 'a4', // 'a4' | 'thermal'
    pendingConfirm: null
  };

  let chartTrend = null;
  let chartCategory = null;
  let chartPayment = null;

  // Helpers
  function fmtINR(v) {
    const n = Number.isFinite(Number(v)) ? Number(v) : 0;
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtINRShort(v) {
    const n = Number.isFinite(Number(v)) ? Number(v) : 0;
    return '₹' + Math.round(n).toLocaleString('en-IN');
  }

  function fmtDate(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return iso || '';
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true });
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function daysUntil(dateStr) {
    if (!dateStr) return 999;
    const target = new Date(dateStr + 'T00:00:00');
    if (isNaN(target.getTime())) return 999;
    const now = new Date();
    return Math.ceil((target - now) / (1000 * 60 * 60 * 24));
  }

  function isAdmin() {
    return state.user && state.user.role === 'admin';
  }

  function toast(msg, type) {
    const box = document.getElementById('toast-container');
    const el = document.createElement('div');
    const bg = type === 'error' ? 'bg-rose-600' : type === 'warning' ? 'bg-amber-600' : 'bg-slate-900 dark:bg-brand-600';
    el.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-white text-xs font-semibold flex items-center gap-2 transition-all duration-200 ${bg}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateY(6px)';
      setTimeout(() => el.remove(), 220);
    }, 2600);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('hidden');
    if (window.lucide) window.lucide.createIcons();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.add('hidden');
  }

  function openConfirm(title, message, onOk) {
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-message').textContent = message;
    state.pendingConfirm = onOk;
    openModal('modal-confirm');
  }

  function applyDB(db) {
    state.products = db.products || [];
    state.suppliers = db.suppliers || [];
    state.customers = db.customers || [];
    state.bills = db.bills || [];
    state.movements = db.movements || [];
  }

  function getCategories() {
    return ['All', ...Array.from(new Set(state.products.map(p => p.category))).sort()];
  }

  // Header & Role Ui
  function updateHeaderBadges() {
    const lowCount = state.products.filter(p => p.stock_qty <= p.reorder_level).length;
    const expCount = state.products.filter(p => daysUntil(p.expiry_date) <= 30).length;
    const badge = document.getElementById('nav-alert-badge');
    const totalAlerts = lowCount + expCount;
    if (badge) {
      if (totalAlerts > 0) {
        badge.textContent = String(totalAlerts);
        badge.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
      }
    }

    const modeBadge = document.getElementById('backend-mode-badge');
    if (modeBadge) {
      if (window.RetailAPI && window.RetailAPI.mode === 'flask-sqlite') {
        modeBadge.textContent = 'Flask + SQLite';
        modeBadge.className = 'hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800';
      } else {
        modeBadge.textContent = 'Local Mode';
        modeBadge.className = 'hidden lg:inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-brand-50 text-brand-700 dark:bg-brand-950/60 dark:text-brand-300 border border-brand-200 dark:border-brand-800';
      }
    }

    const roleBtn = document.getElementById('btn-role-badge');
    if (roleBtn) {
      roleBtn.textContent = isAdmin() ? 'Admin' : 'Cashier';
      roleBtn.className = isAdmin()
        ? 'px-2.5 py-1 rounded-lg text-xs font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200 hover:opacity-90 transition'
        : 'px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200 hover:opacity-90 transition';
    }

    // Hide admin-only buttons when Cashier is active
    document.querySelectorAll('.admin-only').forEach(el => {
      if (isAdmin()) el.classList.remove('hidden');
      else el.classList.add('hidden');
    });
  }

  function switchView(view) {
    if (!isAdmin() && (view === 'suppliers' || view === 'analytics')) {
      toast('Switch to Admin role to access ' + view, 'warning');
      return;
    }
    state.activeView = view;
    document.querySelectorAll('.app-view').forEach(v => v.classList.add('hidden'));
    const target = document.getElementById('view-' + view);
    if (target) target.classList.remove('hidden');

    document.querySelectorAll('.nav-btn').forEach(btn => {
      const active = btn.dataset.nav === view;
      btn.className = active
        ? 'nav-btn px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition bg-white dark:bg-slate-800 text-brand-700 dark:text-brand-300 shadow-xs'
        : 'nav-btn px-3 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 transition text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white';
    });

    document.querySelectorAll('.mobile-nav-btn').forEach(btn => {
      const active = btn.dataset.nav === view;
      btn.className = active
        ? 'mobile-nav-btn w-full px-3 py-2 rounded-lg text-sm font-semibold flex items-center gap-2 text-left bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300'
        : 'mobile-nav-btn w-full px-3 py-2 rounded-lg text-sm font-medium flex items-center gap-2 text-left text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800';
    });

    document.getElementById('mobile-nav').classList.add('hidden');
    renderActiveView();
  }

  function renderActiveView() {
    updateHeaderBadges();
    if (state.activeView === 'pos') renderPOS();
    if (state.activeView === 'inventory') renderInventory();
    if (state.activeView === 'suppliers') renderSuppliersAndLedger();
    if (state.activeView === 'history') renderHistory();
    if (state.activeView === 'customers') renderCustomers();
    if (state.activeView === 'analytics') renderAnalytics();
    if (window.lucide) window.lucide.createIcons();
  }

  // View 1: Advanced Pos
  function renderPOS() {
    // Categories
    const catBox = document.getElementById('pos-category-pills');
    const cats = getCategories();
    if (!cats.includes(state.selectedCategory)) state.selectedCategory = 'All';
    catBox.innerHTML = cats.map(c => `
      <button type="button" data-cat="${esc(c)}" class="pos-cat-btn px-3 py-1.5 rounded-full text-xs font-semibold transition ${
        c === state.selectedCategory
          ? 'bg-brand-600 text-white shadow-xs'
          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
      }">${esc(c)}</button>
    `).join('');

    // Customer dropdown
    const custSel = document.getElementById('pos-customer-select');
    custSel.innerHTML = `<option value="">Walk-in Customer</option>` + state.customers.map(c =>
      `<option value="${esc(c.id)}" ${c.id === state.selectedCustomerId ? 'selected' : ''}>${esc(c.name)} (${esc(c.phone)}) - ${c.loyalty_points} pts</option>`
    ).join('');

    // Held bills bar
    const heldBar = document.getElementById('held-bills-bar');
    if (state.heldBills.length > 0) {
      heldBar.classList.remove('hidden');
      heldBar.innerHTML = `<span class="text-xs font-semibold text-amber-800 dark:text-amber-200">Held Bills (${state.heldBills.length}):</span>` +
        state.heldBills.map((hb, i) => `
          <button type="button" data-resume-held="${i}" class="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-amber-300 dark:border-amber-700 text-xs font-semibold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 transition">
            Resume #${i + 1} (${hb.items.reduce((a, x) => a + x.qty, 0)} items)
          </button>
        `).join('');
    } else {
      heldBar.classList.add('hidden');
    }

    renderPOSGrid();
    renderCart();
  }

  function renderPOSGrid() {
    const grid = document.getElementById('pos-product-grid');
    const q = (document.getElementById('pos-search').value || '').trim().toLowerCase();
    const sort = document.getElementById('pos-sort').value;

    let list = state.products.filter(p => {
      const mCat = state.selectedCategory === 'All' || p.category === state.selectedCategory;
      const mQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').includes(q);
      return mCat && mQ;
    });

    if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'price-asc') list.sort((a, b) => a.selling_price - b.selling_price);
    if (sort === 'price-desc') list.sort((a, b) => b.selling_price - a.selling_price);
    if (sort === 'stock-asc') list.sort((a, b) => a.stock_qty - b.stock_qty);

    if (!list.length) {
      grid.innerHTML = `<div class="col-span-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-10 text-center text-slate-500 text-sm">No matching products. Scan a barcode or clear filters.</div>`;
      return;
    }

    grid.innerHTML = list.map(p => {
      const inCart = state.cart.find(c => c.product_id === p.id);
      const qty = inCart ? inCart.qty : 0;
      const isOut = p.stock_qty <= 0;
      const isLow = !isOut && p.stock_qty <= p.reorder_level;
      const expDays = daysUntil(p.expiry_date);
      const expSoon = expDays <= 30;
      const maxed = qty >= p.stock_qty;

      const stockBadge = isOut
        ? '<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">Out of Stock</span>'
        : isLow
          ? `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Low: ${p.stock_qty}</span>`
          : `<span class="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">${p.stock_qty} in stock</span>`;

      return `
        <div class="bg-white dark:bg-slate-900 rounded-2xl border ${qty > 0 ? 'border-brand-500 ring-1 ring-brand-500/30' : 'border-slate-200 dark:border-slate-800'} p-3.5 shadow-xs flex flex-col justify-between gap-2.5 hover:shadow-md transition">
          <div>
            <div class="flex items-center justify-between gap-1.5 mb-1">
              <span class="text-[10px] font-mono font-semibold text-slate-400">${esc(p.sku)} • ${esc(p.barcode || '')}</span>
              ${stockBadge}
            </div>
            <h3 class="font-bold text-sm text-slate-900 dark:text-white leading-snug">${esc(p.name)}</h3>
            <div class="flex items-center flex-wrap gap-1.5 mt-1">
              <span class="text-[11px] text-slate-500 dark:text-slate-400">${esc(p.category)} • GST ${p.gst_rate}%</span>
              ${expSoon ? `<span class="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-orange-100 text-orange-700 dark:bg-orange-950 dark:text-orange-300">Exp ${expDays <= 0 ? 'Expired' : expDays + 'd'}</span>` : ''}
            </div>
          </div>
          <div class="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
            <div>
              <span class="text-base font-extrabold text-slate-900 dark:text-white">${fmtINR(p.selling_price)}</span>
              <span class="text-[11px] text-slate-400">/${esc(p.unit)}</span>
            </div>
            <button type="button" data-add-cart="${esc(p.id)}" ${isOut || maxed ? 'disabled' : ''}
              class="px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 transition ${
                isOut || maxed
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                  : 'bg-brand-600 hover:bg-brand-700 text-white shadow-xs'
              }">
              <i data-lucide="plus" class="w-3.5 h-3.5"></i>
              <span>${qty > 0 ? 'Add (' + qty + ')' : 'Add'}</span>
            </button>
          </div>
        </div>
      `;
    }).join('');
    if (window.lucide) window.lucide.createIcons();
  }

  function computeTotals() {
    let subtotal = 0;
    let rawGst = 0;
    let totalCost = 0;
    state.cart.forEach(item => {
      const line = item.unit_price * item.qty;
      subtotal += line;
      rawGst += line * (item.gst_rate / 100);
      totalCost += item.cost_price * item.qty;
    });
    const discPct = Math.min(50, Math.max(0, Number(state.discountPct) || 0));
    const cust = state.customers.find(c => c.id === state.selectedCustomerId);
    const maxPts = cust ? cust.loyalty_points : 0;
    const loyalty = Math.min(maxPts, Math.max(0, Math.floor(Number(state.loyaltyRedeem) || 0)));
    const discountAmt = Math.min(subtotal, subtotal * (discPct / 100) + loyalty);
    const ratio = subtotal > 0 ? Math.max(0, (subtotal - discountAmt) / subtotal) : 0;
    const gstAmt = rawGst * ratio;
    const grandTotal = Math.max(0, subtotal - discountAmt + gstAmt);
    const estProfit = (subtotal - discountAmt) - totalCost;
    return { subtotal, discountAmt, gstAmt, grandTotal, estProfit, loyalty, maxPts };
  }

  function renderCart() {
    const listEl = document.getElementById('cart-items-list');
    const count = state.cart.reduce((a, i) => a + i.qty, 0);
    document.getElementById('cart-count-badge').textContent = String(count);

    document.querySelectorAll('.pay-mode-btn').forEach(btn => {
      const active = btn.dataset.pay === state.paymentMode;
      btn.className = active
        ? 'pay-mode-btn py-1.5 rounded-lg text-xs font-semibold border transition bg-brand-600 text-white border-brand-600'
        : 'pay-mode-btn py-1.5 rounded-lg text-xs font-semibold border transition bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700';
    });

    // Cash change calculator visibility
    const cashBox = document.getElementById('cash-change-box');
    if (state.paymentMode === 'Cash') cashBox.classList.remove('hidden');
    else cashBox.classList.add('hidden');

    // Loyalty input visibility
    const cust = state.customers.find(c => c.id === state.selectedCustomerId);
    const loyaltyRow = document.getElementById('loyalty-redeem-row');
    if (cust && cust.loyalty_points > 0) {
      loyaltyRow.classList.remove('hidden');
      document.getElementById('loyalty-avail-label').textContent = `Redeem Points (Max ${cust.loyalty_points} = ₹${cust.loyalty_points})`;
      document.getElementById('bill-loyalty-input').max = String(cust.loyalty_points);
    } else {
      loyaltyRow.classList.add('hidden');
      state.loyaltyRedeem = 0;
      document.getElementById('bill-loyalty-input').value = '0';
    }

    if (!state.cart.length) {
      listEl.innerHTML = `
        <div class="py-7 text-center">
          <div class="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 flex items-center justify-center mx-auto mb-2">
            <i data-lucide="scan-barcode" class="w-5 h-5"></i>
          </div>
          <p class="text-xs font-medium text-slate-500 dark:text-slate-400">Cart is empty</p>
          <p class="text-[11px] text-slate-400 mt-0.5">Scan barcode (e.g. 8901001001) or click Add</p>
        </div>
      `;
    } else {
      listEl.innerHTML = state.cart.map(item => {
        const prod = state.products.find(p => p.id === item.product_id);
        const maxS = prod ? prod.stock_qty : item.qty;
        return `
          <div class="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-100 dark:border-slate-800">
            <div class="min-w-0 flex-1">
              <p class="text-xs font-semibold text-slate-900 dark:text-white truncate">${esc(item.product_name)}</p>
              <p class="text-[11px] text-slate-500 dark:text-slate-400">${fmtINR(item.unit_price)} × ${item.qty} (GST ${item.gst_rate}%)</p>
            </div>
            <div class="flex items-center gap-1 shrink-0">
              <button type="button" data-cart-dec="${esc(item.product_id)}" class="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold">−</button>
              <span class="w-5 text-center text-xs font-bold">${item.qty}</span>
              <button type="button" data-cart-inc="${esc(item.product_id)}" ${item.qty >= maxS ? 'disabled' : ''} class="w-6 h-6 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-xs font-bold">+</button>
              <span class="w-16 text-right text-xs font-bold">${fmtINR(item.unit_price * item.qty)}</span>
              <button type="button" data-cart-rem="${esc(item.product_id)}" class="p-1 text-slate-400 hover:text-rose-500"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
            </div>
          </div>
        `;
      }).join('');
    }

    const t = computeTotals();
    document.getElementById('summary-subtotal').textContent = fmtINR(t.subtotal);
    document.getElementById('summary-discount').textContent = '-' + fmtINR(t.discountAmt);
    document.getElementById('summary-gst').textContent = fmtINR(t.gstAmt);
    document.getElementById('summary-total').textContent = fmtINR(t.grandTotal);
    document.getElementById('summary-profit').textContent = isAdmin() ? `Est. Profit: ${fmtINR(t.estProfit)}` : '';

    const change = Math.max(0, (Number(state.cashTendered) || 0) - t.grandTotal);
    document.getElementById('cash-change-output').textContent = fmtINR(change);

    document.getElementById('btn-checkout').disabled = state.cart.length === 0;
    document.getElementById('btn-hold-bill').disabled = state.cart.length === 0;
    if (window.lucide) window.lucide.createIcons();
  }

  function addToCart(productId) {
    const prod = state.products.find(p => p.id === productId);
    if (!prod || prod.stock_qty <= 0) {
      toast('Item is out of stock', 'error');
      return;
    }
    const existing = state.cart.find(c => c.product_id === productId);
    if (existing) {
      if (existing.qty >= prod.stock_qty) {
        toast(`Only ${prod.stock_qty} ${prod.unit} available`, 'warning');
        return;
      }
      existing.qty += 1;
    } else {
      state.cart.push({
        product_id: prod.id, sku: prod.sku, product_name: prod.name, category: prod.category,
        cost_price: prod.cost_price, unit_price: prod.selling_price, gst_rate: prod.gst_rate, qty: 1
      });
    }
    renderPOSGrid();
    renderCart();
  }

  function handleBarcodeScan(rawCode) {
    const code = (rawCode || '').trim().toLowerCase();
    if (!code) return;
    const match = state.products.find(p => (p.barcode || '').toLowerCase() === code || p.sku.toLowerCase() === code);
    if (!match) {
      toast(`No product found for code "${rawCode}"`, 'error');
      return;
    }
    addToCart(match.id);
    toast(`Scanned: ${match.name}`);
  }

  function updateCartQty(productId, delta) {
    const idx = state.cart.findIndex(c => c.product_id === productId);
    if (idx === -1) return;
    const prod = state.products.find(p => p.id === productId);
    const next = state.cart[idx].qty + delta;
    if (next <= 0) state.cart.splice(idx, 1);
    else if (prod && next > prod.stock_qty) { toast(`Max stock: ${prod.stock_qty}`, 'warning'); return; }
    else state.cart[idx].qty = next;
    renderPOSGrid();
    renderCart();
  }

  async function checkoutBill() {
    if (!state.cart.length) return;
    const cust = state.customers.find(c => c.id === state.selectedCustomerId);
    try {
      const result = await window.RetailAPI.createBill({
        customer_id: cust ? cust.id : null,
        customer_name: cust ? cust.name : 'Walk-in Customer',
        customer_phone: cust ? cust.phone : '',
        cashier_name: state.user.fullName,
        payment_mode: state.paymentMode,
        discount_pct: state.discountPct,
        loyalty_redeemed: state.loyaltyRedeem,
        items: state.cart.map(c => ({ product_id: c.product_id, qty: c.qty }))
      });
      applyDB(result.db);
      state.cart = [];
      state.discountPct = 0;
      state.loyaltyRedeem = 0;
      state.cashTendered = 0;
      document.getElementById('bill-discount-input').value = '0';
      document.getElementById('bill-loyalty-input').value = '0';
      document.getElementById('bill-cash-input').value = '';
      renderPOS();
      updateHeaderBadges();
      toast(`Invoice ${result.bill.invoice_no} generated!`);
      openInvoiceModal(result.bill);
    } catch (err) {
      toast(err.message || 'Checkout failed', 'error');
    }
  }

  // Dual Invoice Modal (A4 & Thermal)
  function openInvoiceModal(bill) {
    state.activeInvoice = bill;
    renderInvoicePreview();
    openModal('modal-invoice');
  }

  function renderInvoicePreview() {
    const b = state.activeInvoice;
    if (!b) return;
    const area = document.getElementById('invoice-print-area');
    const cgst = b.gst_amt / 2;
    const sgst = b.gst_amt / 2;

    document.querySelectorAll('.inv-fmt-btn').forEach(btn => {
      const active = btn.dataset.invFmt === state.invoiceFormat;
      btn.className = active
        ? 'inv-fmt-btn px-2.5 py-1 rounded-lg text-xs font-semibold bg-brand-600 text-white'
        : 'inv-fmt-btn px-2.5 py-1 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
    });

    if (state.invoiceFormat === 'thermal') {
      area.innerHTML = `
        <div class="receipt-thermal">
          <div class="text-center border-b border-dashed border-slate-500 pb-2 mb-2">
            <div class="font-bold text-sm">RETAILPRO SUPERMARKET</div>
            <div>MG Road, Indore (M.P.)</div>
            <div>GSTIN: 23AABCR1234F1Z5</div>
          </div>
          <div class="mb-2">
            <div>INV: ${esc(b.invoice_no)} ${b.status === 'REFUNDED' ? '[REFUNDED]' : ''}</div>
            <div>DT : ${esc(fmtDate(b.created_at))}</div>
            <div>CUS: ${esc(b.customer_name)}</div>
            <div>PAY: ${esc(b.payment_mode)} | BY: ${esc(b.cashier_name)}</div>
          </div>
          <div class="border-t border-b border-dashed border-slate-500 py-1.5 my-1.5">
            ${b.items.map(i => `
              <div class="flex justify-between">
                <span class="truncate pr-2">${esc(i.product_name.slice(0, 18))}</span>
                <span>${fmtINR(i.line_total)}</span>
              </div>
              <div class="text-[10px] text-slate-600 mb-1">${i.qty} x ${fmtINR(i.unit_price)} (GST ${i.gst_rate}%)</div>
            `).join('')}
          </div>
          <div class="space-y-0.5">
            <div class="flex justify-between"><span>SUBTOTAL</span><span>${fmtINR(b.subtotal)}</span></div>
            ${b.discount_amt > 0 ? `<div class="flex justify-between"><span>DISCOUNT</span><span>-${fmtINR(b.discount_amt)}</span></div>` : ''}
            <div class="flex justify-between"><span>CGST + SGST</span><span>${fmtINR(b.gst_amt)}</span></div>
            <div class="flex justify-between font-bold text-sm border-t border-dashed border-slate-500 pt-1 mt-1">
              <span>TOTAL</span><span>${fmtINR(b.grand_total)}</span>
            </div>
          </div>
          <div class="text-center mt-3 pt-2 border-t border-dashed border-slate-500 text-[10px]">
            *** THANK YOU! VISIT AGAIN ***
          </div>
        </div>
      `;
      return;
    }

    // Formal A4 GST Tax Invoice
    area.innerHTML = `
      <div class="text-slate-800">
        <div class="flex items-start justify-between border-b border-slate-200 pb-4 mb-4">
          <div>
            <h2 class="text-lg font-extrabold text-slate-900">RETAILPRO SUPERMARKET</h2>
            <p class="text-xs text-slate-500">42 MG Road, Indore, Madhya Pradesh - 452001</p>
            <p class="text-xs text-slate-500">GSTIN: 23AABCR1234F1Z5 • Ph: +91 731-4029100</p>
          </div>
          <div class="text-right">
            <span class="px-2.5 py-1 rounded-full text-xs font-bold ${b.status === 'REFUNDED' ? 'bg-rose-100 text-rose-700' : 'bg-emerald-100 text-emerald-700'}">${esc(b.status)}</span>
            <p class="text-xs font-mono font-bold text-slate-900 mt-1">${esc(b.invoice_no)}</p>
          </div>
        </div>
        <div class="grid grid-cols-2 gap-3 text-xs bg-slate-50 p-3 rounded-xl mb-4">
          <div>
            <p class="text-slate-400">Billed To</p>
            <p class="font-bold text-slate-900">${esc(b.customer_name)}</p>
            ${b.customer_phone ? `<p class="text-slate-500">${esc(b.customer_phone)}</p>` : ''}
          </div>
          <div class="text-right">
            <p class="text-slate-400">Invoice Details</p>
            <p class="font-semibold text-slate-800">${esc(fmtDate(b.created_at))}</p>
            <p class="text-slate-500">Mode: ${esc(b.payment_mode)} • Cashier: ${esc(b.cashier_name)}</p>
          </div>
        </div>
        <table class="w-full text-xs mb-4 border-collapse">
          <thead>
            <tr class="border-b border-slate-300 text-slate-500 uppercase text-[10px]">
              <th class="py-2 text-left">#</th>
              <th class="py-2 text-left">Item &amp; SKU</th>
              <th class="py-2 text-center">Qty</th>
              <th class="py-2 text-right">Rate</th>
              <th class="py-2 text-right">GST</th>
              <th class="py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            ${b.items.map((i, idx) => `
              <tr>
                <td class="py-2 text-slate-400">${idx + 1}</td>
                <td class="py-2"><div class="font-semibold text-slate-900">${esc(i.product_name)}</div><div class="text-[10px] text-slate-400">${esc(i.sku)}</div></td>
                <td class="py-2 text-center">${i.qty}</td>
                <td class="py-2 text-right">${fmtINR(i.unit_price)}</td>
                <td class="py-2 text-right">${i.gst_rate}%</td>
                <td class="py-2 text-right font-semibold">${fmtINR(i.line_total)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        <div class="space-y-1.5 text-xs border-t border-slate-200 pt-3">
          <div class="flex justify-between"><span>Taxable Subtotal</span><span>${fmtINR(b.subtotal)}</span></div>
          ${b.discount_amt > 0 ? `<div class="flex justify-between text-emerald-700"><span>Discount ${b.loyalty_redeemed ? `(incl. ${b.loyalty_redeemed} Loyalty Pts)` : ''}</span><span>-${fmtINR(b.discount_amt)}</span></div>` : ''}
          <div class="flex justify-between"><span>CGST</span><span>${fmtINR(cgst)}</span></div>
          <div class="flex justify-between"><span>SGST</span><span>${fmtINR(sgst)}</span></div>
          <div class="flex justify-between text-base font-extrabold text-slate-900 pt-2 border-t border-slate-200">
            <span>Grand Total</span><span>${fmtINR(b.grand_total)}</span>
          </div>
        </div>
      </div>
    `;
  }

  // View 2: Inventory
  function renderInventory() {
    const catSel = document.getElementById('inv-category-filter');
    const prevCat = catSel.value || 'All';
    const cats = getCategories();
    catSel.innerHTML = cats.map(c => `<option value="${esc(c)}">${c === 'All' ? 'All Categories' : esc(c)}</option>`).join('');
    catSel.value = cats.includes(prevCat) ? prevCat : 'All';

    const retailVal = state.products.reduce((a, p) => a + p.selling_price * p.stock_qty, 0);
    const costVal = state.products.reduce((a, p) => a + p.cost_price * p.stock_qty, 0);
    const lowCount = state.products.filter(p => p.stock_qty <= p.reorder_level).length;
    const expCount = state.products.filter(p => daysUntil(p.expiry_date) <= 30).length;

    document.getElementById('inv-kpi-skus').textContent = String(state.products.length);
    document.getElementById('inv-kpi-cost').textContent = fmtINRShort(costVal);
    document.getElementById('inv-kpi-retail').textContent = fmtINRShort(retailVal);
    document.getElementById('inv-kpi-alerts').textContent = `${lowCount} Low / ${expCount} Exp`;

    const q = (document.getElementById('inv-search').value || '').trim().toLowerCase();
    const status = document.getElementById('inv-status-filter').value;
    const list = state.products.filter(p => {
      const mQ = !q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').includes(q);
      const mC = catSel.value === 'All' || p.category === catSel.value;
      let mS = true;
      if (status === 'low') mS = p.stock_qty > 0 && p.stock_qty <= p.reorder_level;
      if (status === 'out') mS = p.stock_qty <= 0;
      if (status === 'expiring') mS = daysUntil(p.expiry_date) <= 30;
      return mQ && mC && mS;
    });

    const tbody = document.getElementById('inventory-table-body');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-slate-500 text-sm">No matching inventory records.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(p => {
      const margin = p.selling_price > 0 ? (((p.selling_price - p.cost_price) / p.selling_price) * 100).toFixed(1) : '0.0';
      const expDays = daysUntil(p.expiry_date);
      const badge = p.stock_qty <= 0
        ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300">Out</span>'
        : p.stock_qty <= p.reorder_level
          ? '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Low</span>'
          : '<span class="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300">OK</span>';

      return `
        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
          <td class="py-3 px-4">
            <div class="font-semibold text-slate-900 dark:text-white">${esc(p.name)}</div>
            <div class="text-[11px] font-mono text-slate-400">${esc(p.sku)} • ${esc(p.barcode || '')} • Batch ${esc(p.batch_no || '-')}</div>
          </td>
          <td class="py-3 px-4 text-xs text-slate-600 dark:text-slate-300">${esc(p.category)}</td>
          <td class="py-3 px-4 text-right text-xs">
            <div class="font-bold text-slate-900 dark:text-white">${fmtINR(p.selling_price)}</div>
            <div class="text-[11px] text-emerald-600 dark:text-emerald-400">Cost ${fmtINR(p.cost_price)} (${margin}%)</div>
          </td>
          <td class="py-3 px-4 text-center text-xs">${p.gst_rate}%</td>
          <td class="py-3 px-4 text-center text-xs">
            <span class="font-bold">${p.stock_qty}</span> <span class="text-slate-400">${esc(p.unit)}</span>
            <div class="mt-0.5">${badge}</div>
          </td>
          <td class="py-3 px-4 text-center text-xs">
            <span class="${expDays <= 30 ? 'text-orange-600 dark:text-orange-400 font-bold' : 'text-slate-600 dark:text-slate-300'}">${esc(p.expiry_date || 'N/A')}</span>
          </td>
          <td class="py-3 px-4 text-right">
            <div class="inline-flex items-center gap-1">
              <button type="button" data-restock-id="${esc(p.id)}" class="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">+10</button>
              <button type="button" data-edit-id="${esc(p.id)}" class="admin-only p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-brand-600"><i data-lucide="pencil" class="w-4 h-4"></i></button>
              <button type="button" data-delete-id="${esc(p.id)}" class="admin-only p-1.5 rounded-lg text-slate-500 hover:bg-rose-50 dark:hover:bg-rose-950 hover:text-rose-600"><i data-lucide="trash-2" class="w-4 h-4"></i></button>
            </div>
          </td>
        </tr>
      `;
    }).join('');
    updateHeaderBadges();
    if (window.lucide) window.lucide.createIcons();
  }

  // View 3: Suppliers & Stock Ledger
  function renderSuppliersAndLedger() {
    const supGrid = document.getElementById('suppliers-grid');
    supGrid.innerHTML = state.suppliers.map(s => `
      <div class="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs flex flex-col justify-between gap-2">
        <div>
          <div class="flex items-center justify-between gap-2">
            <h4 class="font-bold text-sm text-slate-900 dark:text-white">${esc(s.name)}</h4>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-brand-50 dark:bg-brand-950 text-brand-700 dark:text-brand-300">${esc(s.category)}</span>
          </div>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">Contact: ${esc(s.contact_person)} • ${esc(s.phone)}</p>
          <p class="text-[11px] font-mono text-slate-400 mt-0.5">GSTIN: ${esc(s.gstin || 'N/A')} • ${esc(s.city || 'Indore')}</p>
        </div>
      </div>
    `).join('');

    // Populate PO product select
    const poProdSel = document.getElementById('po-product-select');
    poProdSel.innerHTML = state.products.map(p =>
      `<option value="${esc(p.id)}">${esc(p.sku)} - ${esc(p.name)} (Stock: ${p.stock_qty})</option>`
    ).join('');

    // Render Stock Movement Audit Ledger
    const tbody = document.getElementById('ledger-table-body');
    if (!state.movements.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-500 text-xs">No stock movements logged yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = state.movements.slice(0, 40).map(m => {
      const typeColors = {
        SALE: 'bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-300',
        RESTOCK: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
        RETURN: 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300',
        ADJUSTMENT: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300'
      };
      const deltaClass = m.qty_change >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400';
      return `
        <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs">
          <td class="py-2.5 px-4 text-slate-500">${esc(fmtDate(m.created_at))}</td>
          <td class="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">${esc(m.product_name)} <span class="font-mono text-slate-400">(${esc(m.sku)})</span></td>
          <td class="py-2.5 px-4 text-center"><span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${typeColors[m.movement_type] || ''}">${esc(m.movement_type)}</span></td>
          <td class="py-2.5 px-4 text-center font-mono font-bold ${deltaClass}">${m.qty_change > 0 ? '+' + m.qty_change : m.qty_change}</td>
          <td class="py-2.5 px-4 text-center font-bold">${m.balance_after}</td>
          <td class="py-2.5 px-4 text-slate-500">${esc(m.reference_id || '-')} • ${esc(m.actor)}</td>
        </tr>
      `;
    }).join('');
  }

  // View 4: Bills History & Refunds
  function renderHistory() {
    const q = (document.getElementById('history-search').value || '').trim().toLowerCase();
    const pay = document.getElementById('history-pay-filter').value;
    const list = state.bills.filter(b => {
      const mQ = !q || b.invoice_no.toLowerCase().includes(q) || b.customer_name.toLowerCase().includes(q);
      const mP = pay === 'All' || b.payment_mode === pay || b.status === pay;
      return mQ && mP;
    });

    const tbody = document.getElementById('history-table-body');
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-10 text-center text-slate-500 text-sm">No invoices found.</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(b => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs">
        <td class="py-3 px-4 font-mono font-bold text-brand-700 dark:text-brand-400">${esc(b.invoice_no)}</td>
        <td class="py-3 px-4 text-slate-500">${esc(fmtDate(b.created_at))}</td>
        <td class="py-3 px-4 font-semibold text-slate-900 dark:text-white">${esc(b.customer_name)}</td>
        <td class="py-3 px-4 text-center">${esc(b.payment_mode)}</td>
        <td class="py-3 px-4 text-center">
          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold ${b.status === 'REFUNDED' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'}">${esc(b.status)}</span>
        </td>
        <td class="py-3 px-4 text-right font-bold text-slate-900 dark:text-white">${fmtINR(b.grand_total)}</td>
        <td class="py-3 px-4 text-right">
          <div class="inline-flex items-center gap-1.5">
            <button type="button" data-view-bill="${esc(b.invoice_no)}" class="px-2.5 py-1 rounded-lg bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold hover:bg-brand-100">View</button>
            ${b.status === 'PAID' ? `<button type="button" data-refund-bill="${esc(b.invoice_no)}" class="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 font-semibold hover:bg-rose-100">Refund</button>` : ''}
          </div>
        </td>
      </tr>
    `).join('');
  }

  // View 5: Customers Crm
  function renderCustomers() {
    const tbody = document.getElementById('customers-table-body');
    if (!state.customers.length) {
      tbody.innerHTML = `<tr><td colspan="6" class="py-8 text-center text-slate-500 text-sm">No customers registered yet.</td></tr>`;
      return;
    }
    tbody.innerHTML = state.customers.map(c => `
      <tr class="hover:bg-slate-50 dark:hover:bg-slate-800/50 text-xs">
        <td class="py-3 px-4 font-bold text-slate-900 dark:text-white">${esc(c.name)}</td>
        <td class="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">${esc(c.phone)}</td>
        <td class="py-3 px-4 text-center font-semibold">${c.visits}</td>
        <td class="py-3 px-4 text-right font-bold">${fmtINR(c.total_spent)}</td>
        <td class="py-3 px-4 text-center"><span class="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold">${c.loyalty_points} pts</span></td>
        <td class="py-3 px-4 text-right">
          <button type="button" data-bill-customer="${esc(c.id)}" class="px-3 py-1 rounded-lg bg-brand-600 hover:bg-brand-700 text-white font-semibold">Bill Now</button>
        </td>
      </tr>
    `).join('');
  }

  // View 6: Analytics
  function renderAnalytics() {
    const paidBills = state.bills.filter(b => b.status === 'PAID');
    const netRev = paidBills.reduce((a, b) => a + b.grand_total, 0);
    const grossProfit = paidBills.reduce((a, b) => a + (b.gross_profit || 0), 0);
    const marginPct = netRev > 0 ? ((grossProfit / netRev) * 100).toFixed(1) : '0.0';
    const invRetail = state.products.reduce((a, p) => a + p.selling_price * p.stock_qty, 0);
    const lowCount = state.products.filter(p => p.stock_qty <= p.reorder_level).length;

    document.getElementById('ana-kpi-rev').textContent = fmtINRShort(netRev);
    document.getElementById('ana-kpi-profit').textContent = `${fmtINRShort(grossProfit)} (${marginPct}%)`;
    document.getElementById('ana-kpi-inv').textContent = fmtINRShort(invRetail);
    document.getElementById('ana-kpi-alerts').textContent = String(lowCount);

    // Daily Revenue & Profit Trend
    const byDate = {};
    paidBills.slice().reverse().forEach(b => {
      const day = (b.created_at || '').slice(0, 10) || 'Today';
      if (!byDate[day]) byDate[day] = { rev: 0, profit: 0 };
      byDate[day].rev += b.grand_total;
      byDate[day].profit += (b.gross_profit || 0);
    });
    const dLabels = Object.keys(byDate);
    if (chartTrend) chartTrend.destroy();
    chartTrend = new Chart(document.getElementById('chart-trend'), {
      type: 'bar',
      data: {
        labels: dLabels.length ? dLabels : ['No Data'],
        datasets: [
          { label: 'Revenue (₹)', data: dLabels.map(d => Math.round(byDate[d].rev)), backgroundColor: '#4f46e5', borderRadius: 6 },
          { label: 'Gross Profit (₹)', data: dLabels.map(d => Math.round(byDate[d].profit)), backgroundColor: '#10b981', borderRadius: 6 }
        ]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });

    // Category Breakdown
    const catMap = {};
    paidBills.forEach(b => b.items.forEach(i => { catMap[i.category] = (catMap[i.category] || 0) + i.line_total; }));
    const cLabels = Object.keys(catMap);
    if (chartCategory) chartCategory.destroy();
    chartCategory = new Chart(document.getElementById('chart-category'), {
      type: 'doughnut',
      data: {
        labels: cLabels.length ? cLabels : ['No Sales'],
        datasets: [{
          data: cLabels.length ? cLabels.map(k => Math.round(catMap[k])) : [1],
          backgroundColor: ['#4f46e5', '#10b981', '#f59e0b', '#0ea5e9', '#ec4899', '#8b5cf6'],
          borderWidth: 2
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });

    // Payment Mode Split
    const payMap = { Cash: 0, UPI: 0, Card: 0 };
    paidBills.forEach(b => { payMap[b.payment_mode] = (payMap[b.payment_mode] || 0) + b.grand_total; });
    if (chartPayment) chartPayment.destroy();
    chartPayment = new Chart(document.getElementById('chart-payment'), {
      type: 'bar',
      data: {
        labels: Object.keys(payMap),
        datasets: [{
          label: 'Collection (₹)',
          data: Object.values(payMap).map(v => Math.round(v)),
          backgroundColor: ['#f59e0b', '#6366f1', '#0ea5e9'],
          borderRadius: 6
        }]
      },
      options: { indexAxis: 'y', responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } } }
    });
  }

  // Modals & Forms
  function openProductModal(productId) {
    const form = document.getElementById('form-product');
    form.reset();
    const supSel = document.getElementById('prod-supplier');
    supSel.innerHTML = `<option value="">-- Select Supplier --</option>` + state.suppliers.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
    if (productId) {
      const p = state.products.find(x => x.id === productId);
      if (!p) return;
      document.getElementById('modal-product-title').textContent = 'Edit Product';
      document.getElementById('prod-id').value = p.id;
      document.getElementById('prod-name').value = p.name;
      document.getElementById('prod-sku').value = p.sku;
      document.getElementById('prod-barcode').value = p.barcode || '';
      document.getElementById('prod-category').value = p.category;
      supSel.value = p.supplier_id || '';
      document.getElementById('prod-cost').value = p.cost_price;
      document.getElementById('prod-price').value = p.selling_price;
      document.getElementById('prod-gst').value = String(p.gst_rate);
      document.getElementById('prod-stock').value = p.stock_qty;
      document.getElementById('prod-reorder').value = p.reorder_level;
      document.getElementById('prod-unit').value = p.unit || 'pack';
      document.getElementById('prod-expiry').value = p.expiry_date || '';
    } else {
      document.getElementById('modal-product-title').textContent = 'Add New Product';
      document.getElementById('prod-id').value = '';
      document.getElementById('prod-barcode').value = '890' + String(Date.now()).slice(-7);
      document.getElementById('prod-gst').value = '12';
      document.getElementById('prod-reorder').value = '8';
      document.getElementById('prod-unit').value = 'pack';
    }
    openModal('modal-product');
  }

  function downloadCSV(filename, headers, rows) {
    const lines = [headers.join(','), ...rows.map(r => r.map(c => `"${String(c == null ? '' : c).replace(/"/g, '""')}"`).join(','))];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast(`Exported ${filename}`);
  }

  // Event Wiring
  function bindEvents() {
    document.querySelectorAll('[data-nav]').forEach(btn => btn.addEventListener('click', () => switchView(btn.dataset.nav)));
    document.getElementById('btn-mobile-menu').addEventListener('click', () => document.getElementById('mobile-nav').classList.toggle('hidden'));

    // Dark Mode Toggle
    document.getElementById('btn-theme-toggle').addEventListener('click', () => {
      const dark = document.documentElement.classList.toggle('dark');
      try { localStorage.setItem('retailpro_theme', dark ? 'dark' : 'light'); } catch (e) {}
    });

    // Role / Auth Modal
    document.getElementById('btn-role-badge').addEventListener('click', () => openModal('modal-login'));
    document.getElementById('form-login').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const res = await window.RetailAPI.login(
          document.getElementById('login-username').value,
          document.getElementById('login-password').value
        );
        state.user = res.user;
        closeModal('modal-login');
        toast(`Logged in as ${state.user.fullName}`);
        if (!isAdmin() && (state.activeView === 'suppliers' || state.activeView === 'analytics')) {
          switchView('pos');
        } else {
          renderActiveView();
        }
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.querySelectorAll('[data-quick-role]').forEach(btn => {
      btn.addEventListener('click', () => {
        const r = btn.dataset.quickRole;
        state.user = r === 'admin'
          ? { id: 1, username: 'admin', fullName: 'Store Manager (Admin)', role: 'admin' }
          : { id: 2, username: 'cashier', fullName: 'Counter 1 (Cashier)', role: 'cashier' };
        closeModal('modal-login');
        toast(`Switched to ${state.user.fullName}`);
        if (!isAdmin() && (state.activeView === 'suppliers' || state.activeView === 'analytics')) switchView('pos');
        else renderActiveView();
      });
    });

    // Close modals
    document.querySelectorAll('[data-close-modal]').forEach(btn => btn.addEventListener('click', () => closeModal(btn.dataset.closeModal)));
    document.getElementById('btn-confirm-ok').addEventListener('click', () => {
      if (typeof state.pendingConfirm === 'function') state.pendingConfirm();
      state.pendingConfirm = null;
      closeModal('modal-confirm');
    });

    // POS Controls
    document.getElementById('pos-search').addEventListener('input', renderPOSGrid);
    document.getElementById('pos-sort').addEventListener('change', renderPOSGrid);
    document.getElementById('pos-barcode-form').addEventListener('submit', e => {
      e.preventDefault();
      const inp = document.getElementById('pos-barcode-input');
      handleBarcodeScan(inp.value);
      inp.value = '';
    });

    document.getElementById('pos-category-pills').addEventListener('click', e => {
      const btn = e.target.closest('.pos-cat-btn');
      if (!btn) return;
      state.selectedCategory = btn.dataset.cat;
      renderPOS();
    });

    document.getElementById('pos-product-grid').addEventListener('click', e => {
      const btn = e.target.closest('[data-add-cart]');
      if (btn && !btn.disabled) addToCart(btn.dataset.addCart);
    });

    document.getElementById('pos-customer-select').addEventListener('change', e => {
      state.selectedCustomerId = e.target.value;
      state.loyaltyRedeem = 0;
      document.getElementById('bill-loyalty-input').value = '0';
      renderCart();
    });

    document.getElementById('cart-items-list').addEventListener('click', e => {
      const inc = e.target.closest('[data-cart-inc]');
      const dec = e.target.closest('[data-cart-dec]');
      const rem = e.target.closest('[data-cart-rem]');
      if (inc && !inc.disabled) updateCartQty(inc.dataset.cartInc, 1);
      if (dec) updateCartQty(dec.dataset.cartDec, -1);
      if (rem) {
        state.cart = state.cart.filter(c => c.product_id !== rem.dataset.cartRem);
        renderPOSGrid();
        renderCart();
      }
    });

    document.querySelectorAll('.pay-mode-btn').forEach(btn => {
      btn.addEventListener('click', () => { state.paymentMode = btn.dataset.pay; renderCart(); });
    });

    document.getElementById('bill-discount-input').addEventListener('input', e => {
      state.discountPct = Math.min(50, Math.max(0, Number(e.target.value) || 0));
      renderCart();
    });

    document.getElementById('bill-loyalty-input').addEventListener('input', e => {
      state.loyaltyRedeem = Math.max(0, Math.floor(Number(e.target.value) || 0));
      renderCart();
    });

    document.getElementById('bill-cash-input').addEventListener('input', e => {
      state.cashTendered = Math.max(0, Number(e.target.value) || 0);
      renderCart();
    });

    document.getElementById('btn-clear-cart').addEventListener('click', () => {
      state.cart = [];
      renderPOSGrid();
      renderCart();
      toast('Cart cleared');
    });

    document.getElementById('btn-hold-bill').addEventListener('click', () => {
      if (!state.cart.length) return;
      state.heldBills.push({ items: JSON.parse(JSON.stringify(state.cart)), customerId: state.selectedCustomerId });
      state.cart = [];
      state.selectedCustomerId = '';
      renderPOS();
      toast('Bill placed on hold');
    });

    document.getElementById('held-bills-bar').addEventListener('click', e => {
      const btn = e.target.closest('[data-resume-held]');
      if (!btn) return;
      const idx = Number(btn.dataset.resumeHeld);
      const hb = state.heldBills.splice(idx, 1)[0];
      if (hb) {
        state.cart = hb.items;
        state.selectedCustomerId = hb.customerId || '';
        renderPOS();
        toast('Resumed held bill');
      }
    });

    document.getElementById('btn-checkout').addEventListener('click', checkoutBill);

    // Invoice Modal Controls
    document.querySelectorAll('.inv-fmt-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        state.invoiceFormat = btn.dataset.invFmt;
        renderInvoicePreview();
      });
    });
    document.getElementById('btn-print-invoice').addEventListener('click', () => window.print());

    // Inventory Controls
    document.getElementById('btn-inv-add-product').addEventListener('click', () => openProductModal(null));
    document.getElementById('inv-search').addEventListener('input', renderInventory);
    document.getElementById('inv-category-filter').addEventListener('change', renderInventory);
    document.getElementById('inv-status-filter').addEventListener('change', renderInventory);

    document.getElementById('form-product').addEventListener('submit', async e => {
      e.preventDefault();
      const id = document.getElementById('prod-id').value.trim();
      const payload = {
        name: document.getElementById('prod-name').value.trim(),
        sku: document.getElementById('prod-sku').value.trim().toUpperCase(),
        barcode: document.getElementById('prod-barcode').value.trim(),
        category: document.getElementById('prod-category').value,
        supplier_id: document.getElementById('prod-supplier').value || null,
        cost_price: Number(document.getElementById('prod-cost').value) || 0,
        selling_price: Number(document.getElementById('prod-price').value) || 0,
        gst_rate: Number(document.getElementById('prod-gst').value) || 0,
        stock_qty: Math.max(0, Math.floor(Number(document.getElementById('prod-stock').value) || 0)),
        reorder_level: Math.max(1, Math.floor(Number(document.getElementById('prod-reorder').value) || 8)),
        unit: document.getElementById('prod-unit').value.trim() || 'pack',
        expiry_date: document.getElementById('prod-expiry').value || null,
        actor: state.user.fullName
      };
      try {
        const db = await window.RetailAPI.saveProduct(payload, id || null);
        applyDB(db);
        closeModal('modal-product');
        toast(id ? 'Product updated' : 'Product added');
        renderActiveView();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('inventory-table-body').addEventListener('click', async e => {
      const restock = e.target.closest('[data-restock-id]');
      const edit = e.target.closest('[data-edit-id]');
      const del = e.target.closest('[data-delete-id]');
      if (restock) {
        const db = await window.RetailAPI.restockProduct(restock.dataset.restockId, 10, 'Quick +10 Restock', state.user.fullName);
        applyDB(db);
        toast('Added +10 stock');
        renderInventory();
      }
      if (edit) openProductModal(edit.dataset.editId);
      if (del) {
        const pid = del.dataset.deleteId;
        openConfirm('Delete Product', 'Permanently delete this SKU from inventory?', async () => {
          const db = await window.RetailAPI.deleteProduct(pid);
          applyDB(db);
          toast('Product deleted');
          renderInventory();
        });
      }
    });

    document.getElementById('btn-export-inventory').addEventListener('click', () => {
      downloadCSV('retailpro_inventory.csv',
        ['SKU', 'Barcode', 'Name', 'Category', 'Cost', 'Price', 'GST%', 'Stock', 'Reorder', 'Expiry'],
        state.products.map(p => [p.sku, p.barcode, p.name, p.category, p.cost_price, p.selling_price, p.gst_rate, p.stock_qty, p.reorder_level, p.expiry_date])
      );
    });

    document.getElementById('btn-reset-demo').addEventListener('click', () => {
      openConfirm('Reset Demo Database', 'Restore default products, suppliers, customers, and sample bills?', async () => {
        const db = await window.RetailAPI.resetDemo();
        applyDB(db);
        state.cart = [];
        state.heldBills = [];
        toast('Demo database restored');
        renderActiveView();
      });
    });

    // Suppliers & PO Form
    document.getElementById('form-po-restock').addEventListener('submit', async e => {
      e.preventDefault();
      const pid = document.getElementById('po-product-select').value;
      const qty = Math.max(1, Math.floor(Number(document.getElementById('po-qty').value) || 0));
      const notes = document.getElementById('po-notes').value.trim() || 'Purchase Order Restock';
      try {
        const db = await window.RetailAPI.restockProduct(pid, qty, notes, state.user.fullName);
        applyDB(db);
        document.getElementById('po-notes').value = '';
        toast(`Purchase Order received (+${qty} units)`);
        renderSuppliersAndLedger();
        updateHeaderBadges();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('form-supplier').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const db = await window.RetailAPI.addSupplier({
          name: document.getElementById('sup-name').value.trim(),
          contact_person: document.getElementById('sup-contact').value.trim(),
          phone: document.getElementById('sup-phone').value.trim(),
          gstin: document.getElementById('sup-gstin').value.trim().toUpperCase(),
          category: document.getElementById('sup-category').value.trim() || 'General',
          city: document.getElementById('sup-city').value.trim() || 'Indore'
        });
        applyDB(db);
        e.target.reset();
        closeModal('modal-supplier');
        toast('Supplier added');
        renderSuppliersAndLedger();
      } catch (err) {
        toast(err.message, 'error');
      }
    });
    document.getElementById('btn-open-supplier-modal').addEventListener('click', () => openModal('modal-supplier'));

    // History & Refunds
    document.getElementById('history-search').addEventListener('input', renderHistory);
    document.getElementById('history-pay-filter').addEventListener('change', renderHistory);
    document.getElementById('history-table-body').addEventListener('click', e => {
      const view = e.target.closest('[data-view-bill]');
      const ref = e.target.closest('[data-refund-bill]');
      if (view) {
        const bill = state.bills.find(b => b.invoice_no === view.dataset.viewBill);
        if (bill) openInvoiceModal(bill);
      }
      if (ref) {
        const inv = ref.dataset.refundBill;
        openConfirm('Process Refund', `Refund ${inv} and restore all billed items back into stock?`, async () => {
          try {
            const db = await window.RetailAPI.refundBill(inv, state.user.fullName);
            applyDB(db);
            toast(`${inv} refunded & stock restored`);
            renderHistory();
            updateHeaderBadges();
          } catch (err) {
            toast(err.message, 'error');
          }
        });
      }
    });

    document.getElementById('btn-export-sales').addEventListener('click', () => {
      downloadCSV('retailpro_sales.csv',
        ['Invoice', 'Date', 'Customer', 'Payment', 'Status', 'Subtotal', 'Discount', 'GST', 'Total', 'Gross Profit'],
        state.bills.map(b => [b.invoice_no, fmtDate(b.created_at), b.customer_name, b.payment_mode, b.status, b.subtotal, b.discount_amt, b.gst_amt, b.grand_total, b.gross_profit])
      );
    });

    // Customers CRM
    document.getElementById('btn-open-customer-modal').addEventListener('click', () => openModal('modal-customer'));
    document.getElementById('form-customer').addEventListener('submit', async e => {
      e.preventDefault();
      try {
        const db = await window.RetailAPI.addCustomer({
          name: document.getElementById('cust-name').value.trim(),
          phone: document.getElementById('cust-phone').value.trim(),
          email: document.getElementById('cust-email').value.trim()
        });
        applyDB(db);
        e.target.reset();
        closeModal('modal-customer');
        toast('Customer registered');
        renderCustomers();
      } catch (err) {
        toast(err.message, 'error');
      }
    });

    document.getElementById('customers-table-body').addEventListener('click', e => {
      const btn = e.target.closest('[data-bill-customer]');
      if (!btn) return;
      state.selectedCustomerId = btn.dataset.billCustomer;
      switchView('pos');
      toast('Customer attached to current bill');
    });
  }

  // Init
  async function init() {
    try {
      if (localStorage.getItem('retailpro_theme') === 'dark') {
        document.documentElement.classList.add('dark');
      }
    } catch (e) {}

    bindEvents();
    const db = await window.RetailAPI.bootstrap();
    applyDB(db);
    switchView('pos');
  }

  window.addEventListener('DOMContentLoaded', init);
})();
