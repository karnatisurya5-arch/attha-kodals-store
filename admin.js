const admin$ = selector => document.querySelector(selector);
const adminMessage = admin$('#adminMessage');
const adminStatus = admin$('#modeStatus');
const loginPanel = admin$('#loginPanel');
const dashboard = admin$('#dashboard');
let supabaseClient = null;
let products = [];
let currentImagePath = '';
let currentUser = null;
const orderStatuses = ['new', 'confirmed', 'preparing', 'dispatched', 'delivered', 'cancelled'];

function escapeHtml(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function showMessage(message, success) {
  adminMessage.textContent = message;
  adminMessage.classList.add('visible');
  adminMessage.classList.toggle('success', Boolean(success));
}

function setSignedIn(isSignedIn) {
  dashboard.classList.toggle('hidden', !isSignedIn);
  loginPanel.classList.toggle('hidden', isSignedIn);
  adminStatus.textContent = isSignedIn ? 'Connected securely' : 'Sign-in required';
}

function slugify(value) {
  return value.trim().toLocaleLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function formatPrice(value) {
  return '₹' + Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 });
}

function setBusy(button, busy, busyText) {
  if (!button.dataset.defaultText) button.dataset.defaultText = button.textContent;
  button.disabled = busy;
  button.textContent = busy ? busyText : button.dataset.defaultText;
}

async function checkOwner(user) {
  const { data, error } = await supabaseClient.from('admin_users')
    .select('role').eq('user_id', user.id).maybeSingle();
  if (error) {
    showMessage('Could not verify owner permissions: ' + error.message);
    await supabaseClient.auth.signOut();
    return false;
  }
  if (!data) {
    showMessage('This account is not listed as an authorised store admin. Ask the owner to grant access.');
    await supabaseClient.auth.signOut();
    return false;
  }
  return true;
}

async function loadDashboard() {
  const [productResult, orderResult] = await Promise.all([
    supabaseClient.from('products').select('*').order('sort_order', { ascending: true }),
    supabaseClient.from('orders').select('*').order('created_at', { ascending: false }).limit(100)
  ]);
  if (productResult.error) {
    showMessage('Could not load products: ' + productResult.error.message);
    return;
  }
  products = productResult.data || [];
  renderProducts();
  admin$('#seedButton').classList.toggle('hidden', products.length > 0);
  if (orderResult.error) {
    admin$('#ordersTable').innerHTML = `<tr><td class="admin-empty" colspan="5">Could not load orders: ${escapeHtml(orderResult.error.message)}</td></tr>`;
  } else {
    renderOrders(orderResult.data || []);
  }
}

function renderProducts() {
  const body = admin$('#productsTable');
  if (!products.length) {
    body.innerHTML = '<tr><td class="admin-empty" colspan="5">No products in the connected catalogue yet. Load the starter catalogue or create a product.</td></tr>';
    return;
  }
  body.innerHTML = products.map(product => `<tr>
    <td><b>${escapeHtml(product.name)}</b><small>${escapeHtml(product.category)}${product.featured ? ' · Featured' : ''}</small></td>
    <td>${formatPrice(product.price)}<small>${escapeHtml(product.weight)}${product.weight_pending ? ' · verify size' : ''}</small></td>
    <td>${escapeHtml(product.stock_status || 'in_stock')}</td>
    <td>${product.is_active ? 'Public' : 'Archived'}</td>
    <td><div class="table-actions"><button type="button" data-edit="${escapeHtml(product.id)}">Edit</button><button type="button" data-archive="${escapeHtml(product.id)}">${product.is_active ? 'Archive' : 'Publish'}</button><button type="button" data-delete="${escapeHtml(product.id)}">Delete</button></div></td>
  </tr>`).join('');
}

function renderOrders(orders) {
  const body = admin$('#ordersTable');
  if (!orders.length) {
    body.innerHTML = '<tr><td class="admin-empty" colspan="5">No orders have been recorded in the connected database.</td></tr>';
    return;
  }
  body.innerHTML = orders.map(order => {
    const items = Array.isArray(order.items)
      ? order.items.map(item => `${item.name || item.product_name || 'Item'} × ${item.quantity || 1}`).join(', ')
      : JSON.stringify(order.items || {});
    const date = order.created_at ? new Date(order.created_at).toLocaleDateString() : '';
    const status = orderStatuses.includes(order.order_status) ? order.order_status : 'new';
    const options = orderStatuses.map(value => `<option value="${value}"${value === status ? ' selected' : ''}>${value}</option>`).join('');
    return `<tr><td><b>${escapeHtml(String(order.id).slice(0, 8))}</b><small>${escapeHtml(date)}</small></td><td><b>${escapeHtml(order.customer_name)}</b><small>${escapeHtml(order.phone)}</small></td><td>${escapeHtml(items)}</td><td>${formatPrice(order.total_amount == null ? order.subtotal : order.total_amount)}</td><td><select aria-label="Order status" data-order-status="${escapeHtml(order.id)}">${options}</select></td></tr>`;
  }).join('');
}

function clearProductForm() {
  admin$('#productForm').reset();
  admin$('#productId').value = '';
  admin$('#productActive').checked = true;
  currentImagePath = '';
  admin$('#saveProductButton').textContent = 'Save product';
}

function editProduct(id) {
  const product = products.find(item => item.id === id);
  if (!product) return;
  admin$('#productId').value = product.id;
  admin$('#productName').value = product.name;
  admin$('#productCategory').value = product.category;
  admin$('#productPrice').value = product.price;
  admin$('#productMrp').value = product.mrp == null ? '' : product.mrp;
  admin$('#productWeight').value = product.weight;
  admin$('#productWeightPending').checked = Boolean(product.weight_pending);
  admin$('#productStock').value = product.stock_status || 'in_stock';
  admin$('#productDescription').value = product.description;
  admin$('#productFeatured').checked = Boolean(product.featured);
  admin$('#productActive').checked = Boolean(product.is_active);
  admin$('#productPhoto').value = '';
  currentImagePath = product.image_path || product.image || '';
  admin$('#saveProductButton').textContent = 'Update product';
  admin$('#productForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

async function uploadProductPhoto(file, productId) {
  if (!file) return currentImagePath || null;
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Choose a JPEG, PNG or WebP image.');
  }
  if (file.size > 8 * 1024 * 1024) throw new Error('Product images must be 8 MB or smaller.');
  const extension = file.type === 'image/jpeg' ? 'jpg' : file.type.split('/')[1];
  const path = `catalog/${productId}-${Date.now()}.${extension}`;
  const { error } = await supabaseClient.storage.from('product-images')
    .upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type });
  if (error) throw new Error('Image upload failed: ' + error.message);
  return path;
}

async function saveProduct(event) {
  event.preventDefault();
  const button = admin$('#saveProductButton');
  setBusy(button, true, 'Saving…');
  try {
    const id = admin$('#productId').value || slugify(admin$('#productName').value);
    if (!id) throw new Error('Enter a product name before saving.');
    const photoFile = admin$('#productPhoto').files[0];
    const imagePath = await uploadProductPhoto(photoFile, id);
    const existing = products.find(product => product.id === id);
    const price = Number(admin$('#productPrice').value);
    const mrp = admin$('#productMrp').value ? Number(admin$('#productMrp').value) : null;
    const payload = {
      id,
      name: admin$('#productName').value.trim(),
      category: admin$('#productCategory').value,
      description: admin$('#productDescription').value.trim(),
      price,
      mrp,
      weight: admin$('#productWeight').value.trim(),
      weight_pending: admin$('#productWeightPending').checked,
      image_path: imagePath,
      image_attribution: photoFile ? null : existing && existing.image_attribution || null,
      image_source_url: photoFile ? null : existing && existing.image_source_url || null,
      is_active: admin$('#productActive').checked,
      stock_status: admin$('#productStock').value,
      featured: admin$('#productFeatured').checked,
      sort_order: existing ? existing.sort_order : products.length,
      updated_at: new Date().toISOString()
    };
    const { error } = await supabaseClient.from('products').upsert(payload, { onConflict: 'id' });
    if (error) throw new Error('Could not save product: ' + error.message);
    showMessage('Product saved to the shared catalogue.', true);
    clearProductForm();
    await loadDashboard();
  } catch (error) {
    showMessage(error.message || 'Product save failed.');
  } finally {
    setBusy(button, false, 'Saving…');
  }
}

async function updateProduct(id, values, successMessage) {
  const { error } = await supabaseClient.from('products').update(values).eq('id', id);
  if (error) {
    showMessage('Could not update product: ' + error.message);
    return;
  }
  showMessage(successMessage, true);
  await loadDashboard();
}

async function seedCatalogue(button) {
  if (!Array.isArray(window.ATTHA_PRODUCTS) || window.ATTHA_PRODUCTS.length !== 41) {
    showMessage('The bundled starter catalogue is incomplete; no products were imported.');
    return;
  }
  setBusy(button, true, 'Loading…');
  const rows = window.ATTHA_PRODUCTS.map((product, index) => ({
    id: product.id,
    name: product.name,
    category: product.category,
    description: product.description,
    price: product.price,
    mrp: product.mrp,
    weight: product.weight,
    weight_pending: Boolean(product.weightPending || product.weight_pending),
    image_path: product.image,
    image_attribution: product.imageAttribution || null,
    image_source_url: product.imageSourceUrl || null,
    is_active: true,
    stock_status: 'in_stock',
    sort_order: index,
    featured: Boolean(product.featured)
  }));
  const { error } = await supabaseClient.from('products').insert(rows);
  if (error) {
    showMessage('Could not load starter products: ' + error.message);
  } else {
    const { error: archiveError } = await supabaseClient.from('products')
      .update({ is_active: false, featured: false })
      .eq('id', 'ghee-ariselu-500');
    if (archiveError) {
      showMessage('The starter catalogue loaded, but Ghee Ariselu could not be archived: ' + archiveError.message);
    } else {
      showMessage('The 41 current priced products are now in the shared catalogue.', true);
    }
    await loadDashboard();
  }
  setBusy(button, false, 'Loading…');
}

async function updateOrder(id, status) {
  if (!orderStatuses.includes(status)) {
    showMessage('Select a valid order status.');
    return;
  }
  const { error } = await supabaseClient.from('orders')
    .update({ order_status: status }).eq('id', id);
  if (error) showMessage('Could not update order status: ' + error.message);
  else showMessage('Order status updated.', true);
}

admin$('#loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!supabaseClient) return;
  const button = admin$('#loginButton');
  setBusy(button, true, 'Signing in…');
  const { error } = await supabaseClient.auth.signInWithPassword({
    email: admin$('#ownerEmail').value.trim(),
    password: admin$('#ownerPassword').value
  });
  if (error) showMessage('Sign-in failed: ' + error.message);
  setBusy(button, false, 'Signing in…');
});

admin$('#productForm').addEventListener('submit', saveProduct);
admin$('#clearProductButton').addEventListener('click', clearProductForm);
admin$('#logoutButton').addEventListener('click', async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) showMessage('Sign-out failed: ' + error.message);
});
admin$('#seedButton').addEventListener('click', event => seedCatalogue(event.currentTarget));
document.addEventListener('click', async event => {
  const editButton = event.target.closest('[data-edit]');
  if (editButton) editProduct(editButton.dataset.edit);

  const archiveButton = event.target.closest('[data-archive]');
  if (archiveButton) {
    const product = products.find(item => item.id === archiveButton.dataset.archive);
    if (product) await updateProduct(product.id, { is_active: !product.is_active }, product.is_active ? 'Product archived.' : 'Product published.');
  }

  const deleteButton = event.target.closest('[data-delete]');
  if (deleteButton) {
    const product = products.find(item => item.id === deleteButton.dataset.delete);
    if (product && window.confirm(`Permanently delete ${product.name}? This cannot be undone.`)) {
      const { error } = await supabaseClient.from('products').delete().eq('id', product.id);
      if (error) showMessage('Could not delete product: ' + error.message);
      else {
        showMessage('Product deleted.', true);
        await loadDashboard();
      }
    }
  }
});

document.addEventListener('change', event => {
  if (event.target.matches('[data-order-status]')) {
    updateOrder(event.target.dataset.orderStatus, event.target.value);
  }
});

const config = window.ATTHA_CONFIG || {};
const backendConfigured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
if (backendConfigured && window.supabase && window.supabase.createClient) {
  try {
    supabaseClient = window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey);
    adminStatus.textContent = 'Backend configured';
    admin$('#setupPanel').classList.add('hidden');
    admin$('#loginButton').disabled = false;
    admin$('#loginHelp').textContent = 'Use the owner account created in Supabase Authentication.';
    supabaseClient.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session) {
        currentUser = null;
        setSignedIn(false);
      }
      if (event === 'SIGNED_IN' && session) {
        currentUser = session.user;
        setSignedIn(true);
        checkOwner(currentUser).then(isOwner => {
          if (isOwner) loadDashboard();
          else setSignedIn(false);
        });
      }
    });
    supabaseClient.auth.getSession().then(({ data, error }) => {
      if (error) {
        showMessage('Could not restore the signed-in session: ' + error.message);
        return;
      }
      if (data.session) {
        currentUser = data.session.user;
        checkOwner(currentUser).then(isOwner => {
          if (isOwner) {
            setSignedIn(true);
            loadDashboard();
          }
        });
      }
    });
  } catch (error) {
    showMessage('Could not initialize the secure backend: ' + error.message);
  }
} else if (backendConfigured) {
  showMessage('Supabase values are set, but the Supabase client library did not load.');
  admin$('#loginHelp').textContent = 'Check your connection and reload the page.';
} else {
  adminStatus.textContent = 'Setup required';
  admin$('#loginButton').disabled = true;
}
