let products = Array.isArray(window.ATTHA_PRODUCTS) ? window.ATTHA_PRODUCTS : [];
let cart = {};
let supabaseClient = null;
const $ = selector => document.querySelector(selector);
const money = amount => '₹' + Number(amount).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const pendingProduct = {
  id: 'panasa-thonalu',
  name: 'Panasa Thonalu',
  category: 'Sweets',
  description: 'A traditional Andhra sweet. Current pack size and price are awaiting confirmation from the owners.',
  price: null,
  mrp: null,
  weight: '',
  image: 'products/sweets/Panasa Thonalu.jpg',
  pendingDetails: true
};

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function categoryName(product) {
  if (product.category === 'Pickles' || product.category === 'Traditional Pickles') return 'Veg Pickles';
  if (product.category === 'Traditional Sweets') return 'Sweets';
  return product.category || '';
}

function productName(product) {
  if (product.id === 'poornam-bure') return 'Poornam Burelu';
  if (product.id === 'motichoor-laddu') return 'Mothichur Laddu';
  return product.name;
}

function weightNeedsVerification(product) {
  return Boolean(product.weightPending || product.weight_pending);
}

function assetUrl(path) {
  return 'assets/' + String(path).split('/').map(encodeURIComponent).join('/');
}

function productImage(product) {
  if (product.image_path) {
    if (/^https?:\/\//i.test(product.image_path)) return product.image_path;
    if (/^(commons|products)\//i.test(product.image_path)) return assetUrl(product.image_path);
    if (product.image_path.indexOf('/') >= 0 && supabaseClient) {
      return supabaseClient.storage.from('product-images').getPublicUrl(product.image_path).data.publicUrl;
    }
    return assetUrl(product.image_path);
  }
  return product.image ? assetUrl(product.image) : '';
}

function productCard(product) {
  const image = productImage(product);
  const price = product.price == null ? '<span class="price enquiry-price">Price on enquiry</span>' :
    `<span class="price">${money(product.price)}</span>${product.mrp > product.price ? `<span class="mrp">${money(product.mrp)}</span>` : ''}`;
  const weight = product.weight ? escapeHtml(product.weight) : 'Size to confirm';
  const unavailable = product.pendingDetails || product.stock_status === 'out_of_stock';
  return `<article class="product-card">
    <button class="product-detail-trigger" data-details="${escapeHtml(product.id)}" aria-label="View ${escapeHtml(productName(product))} details">
      <span class="product-photo">${image ? `<img loading="lazy" src="${escapeHtml(image)}" alt="${escapeHtml(productName(product))}">` : '<span class="product-placeholder">Owner product photo<br>to be confirmed</span>'}<span class="product-tag">${escapeHtml(categoryName(product))}</span></span>
      <span class="product-info"><span class="product-title">${escapeHtml(productName(product))}</span><span class="product-description">${escapeHtml(product.description)}</span><span class="price-line">${price}<span class="weight">${weight}${weightNeedsVerification(product) ? ' · verify' : ''}</span></span></span>
    </button>
    ${unavailable
      ? `<button class="enquire-button" data-enquire="${escapeHtml(product.id)}">${product.pendingDetails ? 'Ask for details' : 'Currently unavailable'}</button>`
      : `<button class="add-button" data-add="${escapeHtml(product.id)}" aria-label="Add ${escapeHtml(productName(product))} to bag">Add to bag <span aria-hidden="true">+</span></button>`}
  </article>`;
}

function loadProducts() {
  if (products && !products.some(product => product.id === pendingProduct.id)) products.push(pendingProduct);
  if (window.ATTHA_CONFIG && window.ATTHA_CONFIG.supabaseUrl && window.ATTHA_CONFIG.supabaseAnonKey) {
    if (!window.supabase || !window.supabase.createClient) {
      console.error('Supabase is configured, but the Supabase client library did not load.');
      toast('Could not load the connected catalogue. Showing the saved preview catalogue.');
    } else {
      supabaseClient = window.supabase.createClient(window.ATTHA_CONFIG.supabaseUrl, window.ATTHA_CONFIG.supabaseAnonKey);
      loadRemoteProducts();
    }
  }
  renderProducts();
  renderFeatured();
  renderCart();
}

async function loadRemoteProducts() {
  try {
    const { data, error } = await supabaseClient.from('products')
      .select('*').eq('is_active', true).order('sort_order', { ascending: true });
    if (error) {
      console.error('Could not load the connected catalogue:', error.message);
      toast('Could not reach the live catalogue. Showing saved preview products.');
      return;
    }
    if (!data || !data.length) {
      toast('The live catalogue is empty. Showing saved preview products.');
      return;
    }
    products = data;
    if (!products.some(product => product.id === pendingProduct.id)) products.push(pendingProduct);
    renderProducts();
    renderFeatured();
    renderCart();
  } catch (error) {
    console.error('Could not load the connected catalogue:', error);
    toast('Could not reach the live catalogue. Showing saved preview products.');
  }
}

function getFilteredProducts() {
  const selected = $('#categoryTabs .active')?.dataset.category || 'All';
  const query = ($('#productSearch')?.value || '').trim().toLocaleLowerCase();
  return products.filter(product => {
    const matchesCategory = selected === 'All' || categoryName(product) === selected;
    const searchText = `${productName(product)} ${categoryName(product)} ${product.description || ''}`.toLocaleLowerCase();
    return matchesCategory && searchText.includes(query);
  });
}

function renderProducts() {
  const filtered = getFilteredProducts();
  $('#productGrid').innerHTML = filtered.map(productCard).join('') ||
    '<p class="muted empty-results">No products match your search. Try another name or category.</p>';
}

function renderFeatured() {
  const featured = products.filter(product => product.featured && !product.pendingDetails);
  $('#featuredGrid').innerHTML = featured.map(productCard).join('');
}

function saveCart() {
  localStorage.setItem('ak-cart', JSON.stringify(cart));
  renderCart();
}

function add(id) {
  const product = products.find(item => item.id === id);
  if (!product || product.price == null || product.stock_status === 'out_of_stock') {
    toast('This item is not available to add right now.');
    return;
  }
  cart[id] = (cart[id] || 0) + 1;
  saveCart();
  toast('Added to your bag');
}

function change(id, amount) {
  cart[id] = (cart[id] || 0) + amount;
  if (cart[id] <= 0) delete cart[id];
  saveCart();
}

function renderCart() {
  const entries = Object.entries(cart).filter(([id, quantity]) =>
    products.some(product => product.id === id && product.price != null && product.stock_status !== 'out_of_stock') && quantity > 0);
  $('#cartCount').textContent = entries.reduce((total, [, quantity]) => total + quantity, 0);
  $('#cartItems').innerHTML = entries.length ? entries.map(([id, quantity]) => {
    const product = products.find(item => item.id === id);
    const image = productImage(product);
    return `<div class="cart-row">${image ? `<img src="${escapeHtml(image)}" alt="">` : '<span class="cart-placeholder" aria-hidden="true"></span>'}<div><b>${escapeHtml(productName(product))}</b><small>${escapeHtml(product.weight)} · ${money(product.price)}</small><div class="qty"><button data-change="${escapeHtml(id)}" data-n="-1" aria-label="Decrease ${escapeHtml(productName(product))} quantity">−</button><span>${quantity}</span><button data-change="${escapeHtml(id)}" data-n="1" aria-label="Increase ${escapeHtml(productName(product))} quantity">+</button></div></div><strong>${money(product.price * quantity)}</strong></div>`;
  }).join('') : '<p class="muted">Your bag is waiting for something delicious.</p>';
  const total = entries.reduce((sum, [id, quantity]) => sum + products.find(product => product.id === id).price * quantity, 0);
  $('#cartSubtotal').textContent = money(total);
}

function openCart() {
  $('#cartDrawer').classList.add('show');
  $('#cartOverlay').classList.add('show');
  $('#cartDrawer').setAttribute('aria-hidden', 'false');
}

function closeCart() {
  $('#cartDrawer').classList.remove('show');
  $('#cartOverlay').classList.remove('show');
  $('#cartDrawer').setAttribute('aria-hidden', 'true');
}

function toast(message) {
  const element = $('#toast');
  element.textContent = message;
  element.classList.add('show');
  window.setTimeout(() => element.classList.remove('show'), 2200);
}

function showProductDetails(id) {
  const product = products.find(item => item.id === id);
  if (!product) return;
  const variants = products.filter(item => item.name === product.name && item.category === product.category && item.price != null);
  const image = productImage(product);
  const variantControl = variants.length > 1
    ? `<label class="variant-label" for="detailVariant">Choose a pack</label><select id="detailVariant">${variants.map(variant => `<option value="${escapeHtml(variant.id)}"${variant.id === id ? ' selected' : ''}>${escapeHtml(variant.weight)} · ${money(variant.price)}</option>`).join('')}</select>`
    : '';
  const details = $('#productDetail');
  details.innerHTML = `<div class="detail-layout">${image ? `<img class="detail-photo" src="${escapeHtml(image)}" alt="${escapeHtml(productName(product))}">` : '<div class="detail-photo product-placeholder">Owner product photo<br>to be confirmed</div>'}<div class="detail-copy"><p class="eyebrow">${escapeHtml(categoryName(product))}</p><h2 id="detailName">${escapeHtml(productName(product))}</h2><p>${escapeHtml(product.description)}</p>${product.pendingDetails ? '<p class="detail-note">Pack size and price are still being confirmed. Please enquire before ordering.</p>' : ''}${weightNeedsVerification(product) ? '<p class="detail-note">Please confirm this pack size with the owner before ordering.</p>' : ''}${variantControl}<div class="detail-price">${product.price == null ? 'Price on enquiry' : money(product.price)}</div>${product.price != null ? `<button class="btn primary" data-detail-add="${escapeHtml(product.id)}">Add to bag</button>` : `<button class="btn primary" data-enquire="${escapeHtml(product.id)}">Enquire on WhatsApp</button>`}</div></div>`;
  $('#productDialog').showModal();
}

function enquire(id) {
  const product = products.find(item => item.id === id);
  const name = product ? productName(product) : 'a product';
  const message = `Hello Attha Kodals Homemade Foods! Could you please share current availability, pack size and price for ${name}?`;
  window.open('https://wa.me/919966942039?text=' + encodeURIComponent(message), '_blank', 'noopener');
}

function checkout() {
  const entries = Object.entries(cart).filter(([id, quantity]) => quantity > 0 &&
    products.some(product => product.id === id && product.price != null && product.stock_status !== 'out_of_stock'));
  if (!entries.length) {
    toast('Your bag is empty');
    return;
  }
  const lines = entries.map(([id, quantity]) => {
    const product = products.find(item => item.id === id);
    return `• ${productName(product)} (${product.weight}) × ${quantity} — ${money(product.price * quantity)}`;
  });
  const subtotal = entries.reduce((total, [id, quantity]) =>
    total + products.find(product => product.id === id).price * quantity, 0);
  const message = `Hello Attha Kodals Homemade Foods! I'd like to enquire about this order:\n\n${lines.join('\n')}\n\nSubtotal: ${money(subtotal)}\n\nPlease confirm availability, delivery charges and payment options.`;
  window.open('https://wa.me/919966942039?text=' + encodeURIComponent(message), '_blank', 'noopener');
}

document.addEventListener('click', event => {
  const addButton = event.target.closest('[data-add]');
  if (addButton) add(addButton.dataset.add);

  const quantityButton = event.target.closest('[data-change]');
  if (quantityButton) change(quantityButton.dataset.change, Number(quantityButton.dataset.n));

  const tab = event.target.closest('#categoryTabs [data-category]');
  if (tab) {
    document.querySelectorAll('#categoryTabs button').forEach(button => button.classList.remove('active'));
    tab.classList.add('active');
    renderProducts();
  }

  const categoryCard = event.target.closest('[data-shop-category]');
  if (categoryCard) {
    const category = categoryCard.dataset.shopCategory;
    document.querySelectorAll('#categoryTabs button').forEach(button => {
      button.classList.toggle('active', button.dataset.category === category);
    });
    renderProducts();
  }

  const detailButton = event.target.closest('[data-details]');
  if (detailButton) showProductDetails(detailButton.dataset.details);

  const enquiryButton = event.target.closest('[data-enquire]');
  if (enquiryButton) enquire(enquiryButton.dataset.enquire);

  const detailAddButton = event.target.closest('[data-detail-add]');
  if (detailAddButton) {
    const selectedVariant = $('#detailVariant')?.value || detailAddButton.dataset.detailAdd;
    add(selectedVariant);
    $('#productDialog').close();
  }
});

$('#productSearch').addEventListener('input', renderProducts);
document.addEventListener('change', event => {
  if (!event.target.matches('#detailVariant')) return;
  const product = products.find(item => item.id === event.target.value);
  if (product) {
    $('#detailName').textContent = productName(product);
    $('.detail-price').textContent = money(product.price);
    $('.detail-photo').src = productImage(product);
    $('.detail-copy [data-detail-add]').dataset.detailAdd = product.id;
  }
});
$('#openCart').addEventListener('click', openCart);
$('#closeCart').addEventListener('click', closeCart);
$('#cartOverlay').addEventListener('click', closeCart);
$('#checkoutBtn').addEventListener('click', checkout);
$('#menuToggle').addEventListener('click', () => {
  const navigation = document.querySelector('.site-header nav');
  const isOpen = navigation.classList.toggle('open');
  $('#menuToggle').setAttribute('aria-expanded', String(isOpen));
});
$('#year').textContent = new Date().getFullYear();

try {
  const savedCart = JSON.parse(localStorage.getItem('ak-cart') || '{}');
  if (savedCart && typeof savedCart === 'object' && !Array.isArray(savedCart)) cart = savedCart;
} catch (error) {
  console.error('Could not read the saved shopping bag:', error);
}
loadProducts();
