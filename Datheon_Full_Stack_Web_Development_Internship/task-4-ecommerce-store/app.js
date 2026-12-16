'use strict';
/* Mela Market: an Indian-rupee storefront.
   Catalog: FakeStoreAPI (required by the task) merged with DummyJSON for a bigger range.
   Both APIs price in US dollars, so prices are converted to rupees below (USD_INR is an approximate, editable rate).
   All money is kept in integer paise so quantity, GST and discount math never gives 0.1 + 0.2 style errors. */

/* ---------- config ---------- */
const API_FAKE = 'https://fakestoreapi.com/products';
const API_DUMMY = 'https://dummyjson.com/products?limit=0&select=title,description,category,price,discountPercentage,rating,stock,brand,thumbnail';
const USD_INR = 88;                 // approximate conversion rate
const FREE_SHIPPING_AT = 99900;     // free delivery from ₹999 (after discount)
const SHIPPING_FEE = 7900;          // ₹79 below that
const MAX_QTY = 10;
const PAGE = 12;                    // products shown per "Load more"
const PROMOS = { SAVE10: { pct: 0.10, cap: 100000 } };   // 10% off, up to ₹1,000
// Prices include GST. Rate (%) by category group, used to show the GST contained in an order.
const GST = { Electronics: 18, Jewelry: 3, Clothing: 12, Footwear: 12, Watches: 18, 'Home & Kitchen': 18, Beauty: 18, 'Bags & Eyewear': 18 };
const ORDER = ['Electronics', 'Jewelry', 'Clothing', 'Footwear', 'Watches', 'Home & Kitchen', 'Beauty', 'Bags & Eyewear'];
const FAKE_GROUPS = { electronics: 'Electronics', jewelery: 'Jewelry', jewelry: 'Jewelry', "men's clothing": 'Clothing', "women's clothing": 'Clothing' };
const DUMMY_GROUPS = { laptops: 'Electronics', smartphones: 'Electronics', tablets: 'Electronics', 'mobile-accessories': 'Electronics',
  'womens-jewellery': 'Jewelry', 'mens-shirts': 'Clothing', tops: 'Clothing', 'womens-dresses': 'Clothing', 'mens-shoes': 'Footwear', 'womens-shoes': 'Footwear',
  'mens-watches': 'Watches', 'womens-watches': 'Watches', furniture: 'Home & Kitchen', 'home-decoration': 'Home & Kitchen', 'kitchen-accessories': 'Home & Kitchen',
  beauty: 'Beauty', fragrances: 'Beauty', 'skin-care': 'Beauty', 'womens-bags': 'Bags & Eyewear', sunglasses: 'Bags & Eyewear' };
const ICONS = {
  Electronics: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8M12 17v4"/>',
  Jewelry: '<path d="M6 4h12l3 5-9 11L3 9z"/><path d="M3 9h18M9 4l3 5 3-5"/>',
  Clothing: '<path d="M8 4L3 7l2 4 3-1v10h8V10l3 1 2-4-5-3a4 4 0 0 1-8 0z"/>',
  Footwear: '<path d="M3 16c4 0 5-3 6-7l3 2c1 1 3 2 6 2s3 3 3 3v2H3z"/>',
  Watches: '<circle cx="12" cy="12" r="5"/><path d="M12 9v3l2 1M9 7l1-4h4l1 4M9 17l1 4h4l1-4"/>',
  'Home & Kitchen': '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-6h4v6"/>',
  Beauty: '<path d="M8 21v-8h8v8zM9 13V8h6v5M10 8l1-5h2l1 5"/>',
  'Bags & Eyewear': '<path d="M5 8h14l1 12H4z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'
};
const STATES = ['Andhra Pradesh', 'Arunachal Pradesh', 'Assam', 'Bihar', 'Chhattisgarh', 'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jharkhand', 'Karnataka', 'Kerala', 'Madhya Pradesh', 'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh', 'Uttarakhand', 'West Bengal', 'Chandigarh', 'Jammu and Kashmir', 'Ladakh', 'Puducherry'];
const BANDS = { any: [0, Infinity], u1k: [0, 100000], '1k-5k': [100000, 500000], '5k-20k': [500000, 2000000], '20k+': [2000000, Infinity] };

/* ---------- helpers ---------- */
const $ = s => document.querySelector(s);
const store = {
  get: (k, d) => { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf0 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = p => p % 100 === 0 ? nf0.format(p / 100) : nf2.format(p / 100);   // product prices: whole rupees
const moneyFull = p => nf2.format(p / 100);                                      // order summary: always 2 decimals
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const short = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
const PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' fill='#eef1f6'/><path d='M30 62l14-18 12 14 8-9 10 13z' fill='#c3cad8'/><circle cx='38' cy='36' r='6' fill='#c3cad8'/></svg>");
const eta = days => new Date(Date.now() + days * 864e5).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
// USD -> rupee selling price in paise, with retail-style rounding (₹x,x99)
function inr(usd) {
  const r = Math.round(usd * USD_INR);
  const p = r >= 1000 ? Math.round(r / 100) * 100 - 1 : r >= 100 ? Math.round(r / 10) * 10 - 1 : Math.max(r, 1);
  return p * 100;
}
// Printed MRP (paise) such that the selling price is about pct% below it
function mrpFor(price, pct) {
  const raw = price / 100 / (1 - pct / 100);
  return (raw >= 1000 ? Math.ceil(raw / 100) * 100 : Math.ceil(raw / 10) * 10) * 100;
}

/* ---------- state ---------- */
let products = [];
const view = { cat: 'All', q: '', sort: 'featured', price: 'any', shown: PAGE };
const isStr = v => typeof v === 'string' && v.length > 0;
const isInt = v => Number.isInteger(v) && v >= 0;
let cart = store.get('nm.cart2', []).filter(i => i && isStr(i.id) && isInt(i.price) && isInt(i.mrp) && Number.isInteger(i.qty) && i.qty > 0)
  .map(i => ({ id: i.id, title: String(i.title || 'Item'), price: i.price, mrp: i.mrp, image: String(i.image || ''), group: String(i.group || ''), qty: Math.min(i.qty, MAX_QTY) }));
let promo = store.get('nm.promo2', null);
if (!(typeof promo === 'string' && PROMOS[promo])) promo = null;
let wish = store.get('nm.wish2', []).filter(isStr);

/* ---------- cart actions ---------- */
function saveCart() { store.set('nm.cart2', cart); store.set('nm.promo2', promo); renderCart(); }
function addToCart(id, qty = 1) {
  const p = products.find(x => x.id === id); if (!p) return false;
  const line = cart.find(i => i.id === id);
  if (line) { if (line.qty >= MAX_QTY) { toast(`Limit of ${MAX_QTY} per item reached`); return false; } line.qty = Math.min(MAX_QTY, line.qty + qty); }
  else cart.push({ id: p.id, title: p.title, price: p.price, mrp: p.mrp, image: p.image, group: p.group, qty: Math.min(MAX_QTY, qty) });
  saveCart(); bump(); return true;
}
function removeFromCart(id) { cart = cart.filter(i => i.id !== id); saveCart(); }
function updateQuantity(id, delta) {
  const line = cart.find(i => i.id === id); if (!line) return;
  const next = line.qty + delta;
  if (next <= 0) return removeFromCart(id);
  if (next > MAX_QTY) return toast(`Limit of ${MAX_QTY} per item reached`);
  line.qty = next; saveCart();
}
function calculateTotal() {
  const subtotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const mrpTotal = cart.reduce((s, i) => s + i.mrp * i.qty, 0);
  const discount = promo && subtotal ? Math.min(PROMOS[promo].cap, Math.round(subtotal * PROMOS[promo].pct)) : 0;
  const after = subtotal - discount, keep = subtotal ? after / subtotal : 0;
  // prices already include GST: pull out the tax portion of each line (after the discount), at its category rate
  const gst = Math.round(cart.reduce((s, i) => { const r = GST[i.group] || 18; return s + i.price * i.qty * keep * r / (100 + r); }, 0));
  const shipping = subtotal === 0 ? 0 : after >= FREE_SHIPPING_AT ? 0 : SHIPPING_FEE;
  return { count: cart.reduce((s, i) => s + i.qty, 0), subtotal, discount, after, gst, shipping, total: after + shipping, savings: mrpTotal - subtotal + discount };
}

/* ---------- product data ---------- */
function offPct(p) { return Math.round((1 - p.price / p.mrp) * 100); }
function normFake(p) {
  const usd = Number(p && p.price); if (!p || !p.title || !isFinite(usd) || !Number.isInteger(p.id)) return null;
  const cat = String(p.category || '').toLowerCase(), price = inr(usd);
  return { id: 'f' + p.id, title: String(p.title), brand: '', description: String(p.description || ''), group: FAKE_GROUPS[cat] || cap(cat), image: String(p.image || ''),
    price, mrp: mrpFor(price, 8 + (p.id * 13) % 33), rate: Number(p.rating && p.rating.rate) || 0, count: Number(p.rating && p.rating.count) || 0, stock: null };
}
function normDummy(p) {
  const group = p && DUMMY_GROUPS[p.category], usd = Number(p && p.price);
  if (!group || !p.title || !isFinite(usd) || !Number.isInteger(p.id)) return null;     // skips categories the store doesn't sell (groceries, vehicles...)
  const price = inr(usd);
  return { id: 'd' + p.id, title: String(p.title), brand: String(p.brand || ''), description: String(p.description || ''), group, image: String(p.thumbnail || ''),
    price, mrp: mrpFor(price, Math.max(5, Math.round(Number(p.discountPercentage) || 0))), rate: Number(p.rating) || 0, count: 40 + (p.id * 57) % 860, stock: Number.isFinite(p.stock) ? p.stock : null };
}
function interleave(list) {          // mix categories so the first page of "Featured" isn't one category
  const b = {}; list.forEach(p => (b[p.group] = b[p.group] || []).push(p));
  const keys = Object.keys(b).sort((x, y) => ORDER.indexOf(x) - ORDER.indexOf(y)), out = [];
  for (let i = 0; out.length < list.length; i++) keys.forEach(k => { if (b[k][i]) out.push(b[k][i]); });
  return out;
}
async function getJSON(url) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(url, { signal: ctl.signal });
    if (!r.ok) { const e = new Error('HTTP ' + r.status); e.status = r.status; throw e; }
    return await r.json();
  } finally { clearTimeout(timer); }
}
async function loadProducts() {
  $('#msg').hidden = true; $('#notice').hidden = true; $('#grid').setAttribute('aria-busy', 'true'); skeleton();
  $('#count').textContent = 'Loading products…';
  const [a, b] = await Promise.allSettled([getJSON(API_FAKE), getJSON(API_DUMMY)]);
  const fake = a.status === 'fulfilled' && Array.isArray(a.value) ? a.value.map(normFake).filter(Boolean) : [];
  const dummy = b.status === 'fulfilled' && b.value && Array.isArray(b.value.products) ? b.value.products.map(normDummy).filter(Boolean) : [];
  $('#grid').setAttribute('aria-busy', 'false');
  if (!fake.length && !dummy.length) {
    const e = (a.reason || b.reason || {});
    const why = e.name === 'AbortError' ? 'The store took too long to answer.' : e instanceof TypeError ? 'We could not reach the product server. Check your internet connection.' : 'The product server returned an error.';
    products = []; $('#grid').replaceChildren(); $('#count').textContent = ''; $('#more').hidden = true;
    return showMsg('error', 'Products did not load', why, 'Try again', loadProducts);
  }
  products = interleave([...fake, ...dummy]);
  if (!fake.length || !dummy.length) {                  // one source is down: keep going with the other and say so
    const n = $('#notice'); n.hidden = false; n.innerHTML = `<span>Some products could not be loaded, so you are seeing part of the catalog.</span>`;
    const r = document.createElement('button'); r.type = 'button'; r.textContent = 'Reload'; r.addEventListener('click', loadProducts); n.append(r);
  }
  cart = cart.map(i => { const p = products.find(x => x.id === i.id); return p ? { ...i, price: p.price, mrp: p.mrp, title: p.title, image: p.image, group: p.group } : i; });   // refresh prices from the catalog
  saveCart(); picks(); buildNav(); render();
}

/* ---------- catalog UI ---------- */
function skeleton() {
  $('#grid').innerHTML = Array.from({ length: 8 }, () => `<article class='card skel' aria-hidden='true'><div class='thumb'></div><div class='cbody'><i style='width:40%'></i><i></i><i style='width:70%'></i></div></article>`).join('');
}
function showMsg(kind, title, text, btn, fn) {
  const m = $('#msg'); m.className = 'msg' + (kind === 'error' ? ' error' : ''); m.hidden = false;
  m.innerHTML = `<h2>${esc(title)}</h2><p>${esc(text)}</p>`;
  if (btn) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn'; b.textContent = btn; b.addEventListener('click', fn); m.append(b); }
}
function groups() { return [...new Set(products.map(p => p.group))].sort((x, y) => (ORDER.indexOf(x) < 0 ? 99 : ORDER.indexOf(x)) - (ORDER.indexOf(y) < 0 ? 99 : ORDER.indexOf(y))); }
const wishCount = () => products.filter(p => wish.includes(p.id)).length;
function buildNav() {
  const gs = groups(), n = g => products.filter(p => p.group === g).length;
  const btn = (c, label) => `<button type='button' data-cat='${esc(c)}' aria-pressed='${c === view.cat}'>${label}</button>`;
  $('#catnav').innerHTML = btn('All', 'All products') + gs.map(g => btn(g, esc(g))).join('') + btn('__wish', `♥ Wishlist (${wishCount()})`);
  $('#tiles').innerHTML = gs.map(g => `<button type='button' class='tile' data-cat='${esc(g)}'><svg viewBox='0 0 24 24' aria-hidden='true'>${ICONS[g] || ''}</svg><span><b>${esc(g)}</b><small>${n(g)} products</small></span></button>`).join('');
  $('#footCats').innerHTML = ['All', ...gs].map(g => `<li><button type='button' data-cat='${esc(g)}'>${g === 'All' ? 'All products' : esc(g)}</button></li>`).join('');
}
function picks() {            // hero: three well-rated, heavily discounted items
  const top = products.filter(p => p.rate >= 4 && p.image).sort((a, b) => offPct(b) - offPct(a)).slice(0, 3);
  $('#picks').innerHTML = top.map(p => `<button type='button' class='pick' data-act='view' data-id='${p.id}'><img src='${esc(p.image)}' alt='${esc(short(p.title, 40))}'><b>${money(p.price)}</b><small>${offPct(p)}% off</small></button>`).join('');
}
function visible() {
  const q = view.q.trim().toLowerCase(), [lo, hi] = BANDS[view.price] || BANDS.any;
  const list = products.filter(p => (view.cat === 'All' || (view.cat === '__wish' ? wish.includes(p.id) : p.group === view.cat)) && p.price >= lo && p.price < hi &&
    (!q || (p.title + ' ' + p.brand + ' ' + p.description + ' ' + p.group).toLowerCase().includes(q)));
  if (view.sort === 'low') list.sort((a, b) => a.price - b.price);
  else if (view.sort === 'high') list.sort((a, b) => b.price - a.price);
  else if (view.sort === 'rating') list.sort((a, b) => b.rate - a.rate || b.count - a.count);
  else if (view.sort === 'discount') list.sort((a, b) => offPct(b) - offPct(a));
  return list;
}
const stars = r => `<span class='stars' style='--p:${Math.max(0, Math.min(100, r / 5 * 100)).toFixed(0)}%' role='img' aria-label='Rated ${r.toFixed(1)} out of 5'><i></i></span>`;
function badges(p) {
  const b = [];
  if (p.rate >= 4.5) b.push(`<span class='tag good'>Top rated</span>`);
  if (p.count >= 600) b.push(`<span class='tag'>Bestseller</span>`);
  return b.slice(0, 2).join('');
}
const heart = `<svg viewBox='0 0 24 24' aria-hidden='true'><path d='M12 21s-8-5.2-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.8-8 11-8 11z'/></svg>`;
const wishBtn = p => `<button type='button' class='wish' data-act='wish' data-id='${p.id}' aria-pressed='${wish.includes(p.id)}' aria-label='Wishlist: ${esc(short(p.title, 50))}'>${heart}</button>`;
const priceRow = p => `<div class='pr'><b class='price'>${money(p.price)}</b><s aria-label='MRP'>${money(p.mrp)}</s><span class='off'>${offPct(p)}% off</span></div>`;
function render() {
  const list = visible(), g = $('#grid'), m = $('#msg'), shown = list.slice(0, view.shown);
  $('#count').textContent = list.length ? `Showing ${shown.length} of ${list.length} product${list.length === 1 ? '' : 's'}` : '';
  document.querySelectorAll('[data-cat]').forEach(b => { if (b.hasAttribute('aria-pressed')) b.setAttribute('aria-pressed', b.dataset.cat === view.cat); });
  $('#more').hidden = shown.length >= list.length;
  if (!list.length) {
    g.replaceChildren();
    const w = view.cat === '__wish';
    return showMsg('empty', w ? 'Your wishlist is empty' : 'No products match', w ? 'Tap the heart on any product to save it here.' : 'Try a different search, price range or category.', w ? 'Browse all products' : 'Clear filters',
      () => { view.cat = 'All'; view.q = ''; view.price = 'any'; $('#search').value = ''; $('#price').value = 'any'; view.shown = PAGE; render(); });
  }
  m.hidden = true;
  g.innerHTML = shown.map(p => `<article class='card' data-id='${p.id}'>
    ${wishBtn(p)}
    <button type='button' class='thumb' data-act='view' data-id='${p.id}' aria-label='View details for ${esc(p.title)}'><img src='${esc(p.image)}' alt='' loading='lazy'></button>
    <div class='badges'>${badges(p)}</div>
    <div class='cbody'><span class='cat'>${esc(p.brand || p.group)}</span>
      <h3><button type='button' data-act='view' data-id='${p.id}'>${esc(p.title)}</button></h3>
      <div class='rate'>${stars(p.rate)}<span>${p.rate.toFixed(1)} (${p.count})</span></div>
      ${priceRow(p)}
      <p class='stock'>${p.stock != null && p.stock > 0 && p.stock <= 10 ? `Only ${p.stock} left` : ''}</p>
      <button type='button' class='btn' data-act='add' data-id='${p.id}'>Add to cart</button>
    </div></article>`).join('');
}
function addFeedback(btn) {
  btn.classList.add('done'); btn.textContent = 'Added ✓';
  setTimeout(() => { btn.classList.remove('done'); btn.textContent = btn.dataset.label || 'Add to cart'; }, 1000);
}
function toggleWish(id) {
  const had = wish.includes(id); wish = had ? wish.filter(x => x !== id) : [...wish, id]; store.set('nm.wish2', wish);
  document.querySelectorAll(`[data-act=wish][data-id="${id}"]`).forEach(b => { b.setAttribute('aria-pressed', !had); if (b.textContent.trim()) b.textContent = had ? '♡ Save to wishlist' : '♥ Saved'; });
  const w = document.querySelector('#catnav [data-cat=__wish]'); if (w) w.textContent = `♥ Wishlist (${wishCount()})`;
  toast(had ? 'Removed from wishlist' : 'Saved to wishlist');
  if (view.cat === '__wish') render();
}

/* ---------- cart UI ---------- */
function bump() { const b = $('#badge'); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
function renderCart() {
  const t = calculateTotal(), empty = !cart.length;
  const badge = $('#badge'); badge.hidden = !t.count; badge.textContent = t.count;
  $('#cartBtn').setAttribute('aria-label', `Open cart, ${t.count} item${t.count === 1 ? '' : 's'}`);
  $('#dcount').textContent = t.count ? `(${t.count} item${t.count === 1 ? '' : 's'})` : '';
  $('#empty').hidden = !empty; $('#items').hidden = empty; $('#dfoot').hidden = empty;
  $('#ship').innerHTML = empty ? '' : t.after >= FREE_SHIPPING_AT
    ? `<b style='color:var(--good)'>You have free delivery.</b><div class='bar2'><i style='width:100%'></i></div>`
    : `Add <b>${money(FREE_SHIPPING_AT - t.after)}</b> more for free delivery<div class='bar2'><i style='width:${Math.round(t.after / FREE_SHIPPING_AT * 100)}%'></i></div>`;
  $('#items').innerHTML = cart.map(i => `<li class='item' data-id='${i.id}'>
    <img src='${esc(i.image)}' alt=''>
    <div><h3>${esc(i.title)}</h3><span class='unit'>${money(i.price)} each</span>
      <div class='qty'><button type='button' data-act='dec' data-id='${i.id}' aria-label='Decrease quantity of ${esc(i.title)}'>−</button><output aria-live='polite'>${i.qty}</output><button type='button' data-act='inc' data-id='${i.id}' aria-label='Increase quantity of ${esc(i.title)}' ${i.qty >= MAX_QTY ? 'disabled' : ''}>+</button></div></div>
    <div class='line'><b>${money(i.price * i.qty)}</b><button type='button' class='rm' data-act='rm' data-id='${i.id}' aria-label='Remove ${esc(i.title)} from cart'>Remove</button></div></li>`).join('');
  $('#sum').innerHTML = `<div><dt>Subtotal</dt><dd>${moneyFull(t.subtotal)}</dd></div>` +
    (t.discount ? `<div class='disc'><dt>Discount (${esc(promo)})<button type='button' class='rmpromo' data-act='rmpromo'>remove</button></dt><dd>−${moneyFull(t.discount)}</dd></div>` : '') +
    `<div><dt>Delivery</dt><dd>${t.shipping ? moneyFull(t.shipping) : 'Free'}</dd></div>` +
    `<div class='total'><dt>Total</dt><dd>${moneyFull(t.total)}</dd></div>` +
    `<div class='small'><dt>Includes GST</dt><dd>${moneyFull(t.gst)}</dd></div>` +
    (t.savings > 0 ? `<div class='small save'><dt>You save on MRP</dt><dd>${moneyFull(t.savings)}</dd></div>` : '');
}
const drawer = $('#drawer'), scrim = $('#scrim');
let lastFocus = null;
function openCart() {
  lastFocus = document.activeElement; scrim.hidden = false; drawer.inert = false;
  requestAnimationFrame(() => { scrim.classList.add('on'); drawer.classList.add('open'); });
  $('#page').inert = true; $('#closeCart').focus(); document.body.style.overflow = 'hidden';
}
function closeCart(restore = true) {
  drawer.classList.remove('open'); scrim.classList.remove('on'); drawer.inert = true; $('#page').inert = false;
  setTimeout(() => { if (!drawer.classList.contains('open')) scrim.hidden = true; }, 280);
  document.body.style.overflow = '';
  if (restore && lastFocus && lastFocus.focus) lastFocus.focus();
}
let toastTimer = 0;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2200); }

/* ---------- product details dialog ---------- */
function showDetails(id) {
  const p = products.find(x => x.id === id); if (!p) return;
  $('#pdBody').innerHTML = `<div class='dtop'><div><span class='cat'>${esc(p.brand ? p.brand + ' · ' : '')}${esc(p.group)}</span><h2 id='pdTitle'>${esc(p.title)}</h2></div><button type='button' class='icon' data-act='closedlg' aria-label='Close'>✕</button></div>
    <div class='pd'><img src='${esc(p.image)}' alt='${esc(p.title)}'><div>
      <div class='rate'>${stars(p.rate)}<span>${p.rate.toFixed(1)} (${p.count} ratings)</span></div>
      ${priceRow(p)}<p class='tax'>Inclusive of all taxes (GST ${GST[p.group] || 18}%)</p>
      <div class='badges' style='position:static;flex-direction:row;margin-bottom:6px'>${badges(p)}</div>
      <p>${esc(p.description)}</p>
      <p class='eta'><b>Delivery by ${eta(4)}</b>${p.price >= FREE_SHIPPING_AT ? ' · Free delivery' : ` · Free above ${money(FREE_SHIPPING_AT)}`}${p.stock != null && p.stock > 0 && p.stock <= 10 ? ` · <span style='color:var(--danger)'>Only ${p.stock} left</span>` : ''}</p>
      <div class='pdbtns'><button type='button' class='btn' data-act='add' data-id='${p.id}'>Add to cart</button><button type='button' class='btn ghost' data-act='wish' data-id='${p.id}' aria-pressed='${wish.includes(p.id)}'>${wish.includes(p.id) ? '♥ Saved' : '♡ Save to wishlist'}</button></div></div></div>`;
  $('#details').showModal();
}

/* ---------- checkout ---------- */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PAYMENTS = [['upi', 'UPI (GPay, PhonePe, Paytm)'], ['card', 'Credit or debit card'], ['net', 'Net banking'], ['cod', 'Cash on delivery']];
function orderSummary(t) {
  return `<div class='osum'><h3>Order summary</h3><ul>` +
    cart.map(i => `<li><span>${esc(short(i.title, 34))} × ${i.qty}</span><span>${moneyFull(i.price * i.qty)}</span></li>`).join('') +
    `</ul><ul><li><span>Subtotal</span><span>${moneyFull(t.subtotal)}</span></li>` + (t.discount ? `<li><span>Discount</span><span>−${moneyFull(t.discount)}</span></li>` : '') +
    `<li><span>Delivery</span><span>${t.shipping ? moneyFull(t.shipping) : 'Free'}</span></li>` +
    `<li><b>Total</b><b>${moneyFull(t.total)}</b></li><li><span>Includes GST</span><span>${moneyFull(t.gst)}</span></li></ul></div>`;
}
function openCheckout() {
  if (!cart.length) return;
  closeCart(false);
  const t = calculateTotal();
  $('#coBody').innerHTML = `<div class='dtop'><h2 id='coTitle'>Checkout</h2><button type='button' class='icon' data-act='closedlg' aria-label='Close checkout'>✕</button></div>
  <div class='co'><form id='coForm' novalidate>
    <h3>Delivery address</h3>
    <p class='note'>This is a simulated checkout. No payment is taken, so please don’t enter card or UPI details.</p>
    <div class='fld'><label for='fName'>Full name</label><input id='fName' autocomplete='name' aria-describedby='eName'><small id='eName'></small></div>
    <div class='two'><div class='fld'><label for='fPhone'>Mobile number</label><input id='fPhone' type='tel' inputmode='numeric' maxlength='10' placeholder='10-digit number' autocomplete='tel-national' aria-describedby='ePhone'><small id='ePhone'></small></div>
    <div class='fld'><label for='fEmail'>Email</label><input id='fEmail' type='email' autocomplete='email' aria-describedby='eEmail'><small id='eEmail'></small></div></div>
    <div class='fld'><label for='fAddr'>Address (house, street, area)</label><input id='fAddr' autocomplete='street-address' aria-describedby='eAddr'><small id='eAddr'></small></div>
    <div class='two'><div class='fld'><label for='fCity'>City</label><input id='fCity' autocomplete='address-level2' aria-describedby='eCity'><small id='eCity'></small></div>
    <div class='fld'><label for='fZip'>PIN code</label><input id='fZip' inputmode='numeric' maxlength='6' autocomplete='postal-code' aria-describedby='eZip'><small id='eZip'></small></div></div>
    <div class='fld'><label for='fState'>State</label><select id='fState' aria-describedby='eState'><option value=''>Select state</option>${STATES.map(s => `<option>${s}</option>`).join('')}</select><small id='eState'></small></div>
    <fieldset class='pay'><legend>Payment method</legend>${PAYMENTS.map(([v, l], i) => `<label><input type='radio' name='pay' value='${v}' ${i === 0 ? 'checked' : ''}> ${l}</label>`).join('')}</fieldset>
    <button type='submit' class='btn big' id='placeBtn'>Place order · ${moneyFull(t.total)}</button>
  </form>${orderSummary(t)}</div>`;
  $('#checkout').showModal();
  $('#fName').focus();
}
function validate() {
  const f = { Name: $('#fName').value.trim(), Phone: $('#fPhone').value.trim(), Email: $('#fEmail').value.trim(), Addr: $('#fAddr').value.trim(), City: $('#fCity').value.trim(), Zip: $('#fZip').value.trim(), State: $('#fState').value };
  const err = {
    Name: f.Name.length < 2 ? 'Enter your full name.' : '',
    Phone: !/^[6-9]\d{9}$/.test(f.Phone) ? 'Enter a valid 10-digit mobile number.' : '',
    Email: !EMAIL.test(f.Email) ? 'Enter a valid email address.' : '',
    Addr: f.Addr.length < 5 ? 'Enter your address.' : '',
    City: f.City.length < 2 ? 'Enter your city.' : '',
    Zip: !/^[1-9]\d{5}$/.test(f.Zip) ? 'Enter a valid 6-digit PIN code.' : '',
    State: !f.State ? 'Select your state.' : ''
  };
  let first = null;
  Object.keys(err).forEach(k => {
    $('#e' + k).textContent = err[k]; $('#f' + k).setAttribute('aria-invalid', !!err[k]);
    if (err[k] && !first) first = $('#f' + k);
  });
  if (first) { first.focus(); return null; }
  f.pay = (document.querySelector('input[name=pay]:checked') || {}).value;
  return f;
}
function placeOrder(e) {
  e.preventDefault();
  const f = validate(); if (!f) return;
  const btn = $('#placeBtn'); btn.disabled = true; btn.textContent = 'Processing…';
  const t = calculateTotal(), lines = cart.map(i => ({ ...i }));
  setTimeout(() => {                                   // simulated payment round-trip
    const id = 'MM-' + Math.random().toString(36).slice(2, 8).toUpperCase();
    const how = (PAYMENTS.find(p => p[0] === f.pay) || [0, 'UPI'])[1];
    cart = []; promo = null; saveCart();
    $('#coBody').innerHTML = `<div class='thanks'><div class='tick' aria-hidden='true'>✓</div><h2 id='coTitle'>Order placed</h2>
      <p>Thanks, ${esc(f.Name.split(' ')[0])}. We’d send a confirmation to ${esc(f.Email)}.</p><p>Order number <b>${id}</b></p>
      <p>Arriving by <b>${eta(4)}</b> at ${esc(f.City)}, ${esc(f.State)} ${esc(f.Zip)}</p><p>Payment: ${esc(how)}${f.pay === 'cod' ? ` (pay ${moneyFull(t.total)} on delivery)` : ''}</p>
      <div class='osum'><ul>${lines.map(i => `<li><span>${esc(short(i.title, 34))} × ${i.qty}</span><span>${moneyFull(i.price * i.qty)}</span></li>`).join('')}<li><b>Total</b><b>${moneyFull(t.total)}</b></li></ul></div>
      <button type='button' class='btn' data-act='closedlg' id='doneBtn'>Continue shopping</button></div>`;
    $('#doneBtn').focus();
  }, 1200);
}

/* ---------- events ---------- */
function setCat(c) { view.cat = c; view.shown = PAGE; render(); $('#products').scrollIntoView({ behavior: 'smooth' }); }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) {
    const id = el.dataset.id, act = el.dataset.act;
    if (act === 'add') { el.dataset.label = el.dataset.label || el.textContent; if (addToCart(id)) addFeedback(el); }
    else if (act === 'view') showDetails(id);
    else if (act === 'wish') toggleWish(id);
    else if (act === 'more') { view.shown += PAGE; render(); }
    else if (act === 'inc') updateQuantity(id, 1);
    else if (act === 'dec') updateQuantity(id, -1);
    else if (act === 'rm') removeFromCart(id);
    else if (act === 'rmpromo') { promo = null; $('#promoMsg').textContent = ''; saveCart(); }
    else if (act === 'closedlg') el.closest('dialog').close();
    return;
  }
  const c = e.target.closest('[data-cat]');
  if (c && products.length) setCat(c.dataset.cat);
});
$('#cartBtn').addEventListener('click', openCart);
$('#closeCart').addEventListener('click', () => closeCart());
$('#keepShopping').addEventListener('click', () => closeCart());
scrim.addEventListener('click', () => closeCart());
document.addEventListener('keydown', e => { if (e.key === 'Escape' && drawer.classList.contains('open')) closeCart(); });
$('#checkoutBtn').addEventListener('click', openCheckout);
$('#coBody').addEventListener('input', e => {            // clear a field's error as soon as the user edits it
  const f = e.target.closest('.fld input, .fld select'); if (!f) return;
  f.setAttribute('aria-invalid', 'false'); const m = $('#e' + f.id.slice(1)); if (m) m.textContent = '';
});
$('#coBody').addEventListener('submit', e => { if (e.target.id === 'coForm') placeOrder(e); });
$('#details').addEventListener('click', e => { if (e.target === e.currentTarget) e.currentTarget.close(); });
$('#promoForm').addEventListener('submit', e => {
  e.preventDefault();
  const code = $('#promoCode').value.trim().toUpperCase(), m = $('#promoMsg');
  if (!code) { m.className = 'promomsg bad'; m.textContent = 'Enter a code first.'; return; }
  if (PROMOS[code]) { promo = code; m.className = 'promomsg ok'; m.textContent = `${code} applied: ${PROMOS[code].pct * 100}% off, up to ${money(PROMOS[code].cap)}.`; $('#promoCode').value = ''; saveCart(); }
  else { m.className = 'promomsg bad'; m.textContent = 'That code isn’t valid.'; }
});
let searchTimer = 0;
$('#search').addEventListener('input', e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { view.q = e.target.value; view.shown = PAGE; if (products.length) render(); }, 150); });
$('#searchForm').addEventListener('submit', e => { e.preventDefault(); view.q = $('#search').value; view.shown = PAGE; if (products.length) render(); $('#products').scrollIntoView({ behavior: 'smooth' }); });
$('#sort').addEventListener('change', e => { view.sort = e.target.value; view.shown = PAGE; if (products.length) render(); });
$('#price').addEventListener('change', e => { view.price = e.target.value; view.shown = PAGE; if (products.length) render(); });
$('#newsForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('#newsEmail').value.trim();
  if (!EMAIL.test(v)) return toast('Enter a valid email address');
  $('#newsEmail').value = ''; toast('Thanks for subscribing! (demo: nothing was saved)');
});
// broken product images fall back to a placeholder (error events don't bubble, so listen in the capture phase)
document.addEventListener('error', e => { const i = e.target; if (i.tagName === 'IMG' && i.src !== PLACEHOLDER) i.src = PLACEHOLDER; }, true);

$('#year').textContent = new Date().getFullYear();
renderCart();
loadProducts();
