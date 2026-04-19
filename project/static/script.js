// --- GLOBAL STATE ---
let products = [];
let orders = [];

// --- UTILITIES ---
function showToast(msg, error = false) {
    const t = document.createElement('div');
    t.className = 'toast';
    if(error) t.style.background = 'var(--red)';
    else t.style.background = 'var(--green)';
    t.style.color = '#fff';
    t.textContent = msg;
    document.getElementById('toast-container').appendChild(t);
    setTimeout(() => t.remove(), 3000);
}

// --- NAVIGATION ---
const navItems = document.querySelectorAll('.nav-item');
const pageSections = document.querySelectorAll('.page-section');

navItems.forEach(item => {
    item.addEventListener('click', () => {
        const targetPage = item.getAttribute('data-page');
        const pageTitleText = item.innerText.split(' ').slice(1).join(' ') || 'Overview';
        document.getElementById('page-title').innerText = pageTitleText;
        
        // Update nav UI
        navItems.forEach(i => i.classList.remove('active'));
        item.classList.add('active');
        
        // Show section
        pageSections.forEach(s => s.classList.add('hidden'));
        document.getElementById(targetPage).classList.remove('hidden');

        // Lazy load data
        if (targetPage === 'page-overview') updateDashboardStats();
        if (targetPage === 'page-products-list') loadProducts();
        if (targetPage === 'page-orders-list') loadOrders();
        if (targetPage === 'page-order-form') populateProductDropdown();
    });
});

async function updateDashboardStats() {
    const pRes = await fetch('/api/products');
    const oRes = await fetch('/api/orders');
    const productsList = await pRes.json();
    const ordersList = await oRes.json();

    const revenue = ordersList.filter(o => o.status !== 'Cancelled').reduce((s, o) => s + parseFloat(o.total), 0);
    const deliveredCount = ordersList.filter(o => o.status === 'Delivered').length;
    const pendingCount = ordersList.filter(o => o.status === 'New' || o.status === 'In Progress').length;

    // Update UI
    document.getElementById('stat-revenue').innerText = `$${revenue.toFixed(0)}`;
    document.getElementById('stat-orders').innerText = ordersList.length;
    document.getElementById('ov-products').innerText = productsList.length;
    document.getElementById('ov-delivered').innerText = deliveredCount;
    document.getElementById('ov-pending').innerText = pendingCount;
}

// --- PRODUCT MANAGEMENT ---
const productForm = document.getElementById('product-form');

productForm.onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('p-edit-id').value;
    const data = {
        name: document.getElementById('p-name').value,
        price: document.getElementById('p-price').value,
        category: document.getElementById('p-category').value,
        stock: document.getElementById('p-stock').value,
        image: document.getElementById('p-image').value,
        description: document.getElementById('p-description').value
    };

    const url = editId ? `/api/products/${editId}` : '/api/products';
    const method = editId ? 'PUT' : 'POST';

    const res = await fetch(url, {
        method: method,
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(data)
    });

    if (res.ok) {
        showToast(editId ? "Product updated!" : "Product added!");
        productForm.reset();
        document.getElementById('p-edit-id').value = '';
        document.getElementById('product-form-title').innerText = "Add New Product";
        document.getElementById('p-save-btn').innerText = "Save Product";
        if (editId) document.querySelector('[data-page="page-products-list"]').click();
    }
};

async function loadProducts() {
    const res = await fetch('/api/products');
    products = await res.json();
    const grid = document.getElementById('product-grid');
    grid.innerHTML = products.map(p => `
        <div class="product-card">
            <img src="${p.image}" class="product-img" onerror="this.src='https://placehold.co/400x200?text=No+Image'">
            <div class="product-card-body">
                <div style="font-size: 14px; color: var(--text-dim)">${p.category}</div>
                <h3 style="margin: 8px 0">${p.name}</h3>
                <div class="flex" style="justify-content: space-between; align-items: center">
                    <span class="p-price">$${parseFloat(p.price).toFixed(2)}</span>
                    <span style="font-size: 13px; color: ${p.stock < 10 ? 'var(--red)' : 'var(--text-dim)'}">Stock: ${p.stock}</span>
                </div>
                <div class="flex" style="gap: 10px; margin-top: 20px">
                    <button class="btn btn-ghost" onclick="editProduct('${p.id}')" style="flex: 1">Edit</button>
                    <button class="btn btn-ghost" onclick="deleteProduct('${p.id}')" style="flex: 1; color: var(--red)">Delete</button>
                </div>
            </div>
        </div>
    `).join('');
}

async function editProduct(id) {
    const p = products.find(prod => prod.id === id);
    if (!p) return;
    document.getElementById('p-edit-id').value = p.id;
    document.getElementById('p-name').value = p.name;
    document.getElementById('p-price').value = p.price;
    document.getElementById('p-category').value = p.category;
    document.getElementById('p-stock').value = p.stock;
    document.getElementById('p-image').value = p.image;
    document.getElementById('p-description').value = p.description;
    
    document.getElementById('product-form-title').innerText = "Edit Product";
    document.getElementById('p-save-btn').innerText = "Update Product";
    document.querySelector('[data-page="page-add-product"]').click();
}

async function deleteProduct(id) {
    if (!confirm("Are you sure?")) return;
    const res = await fetch(`/api/products/${id}`, { method: 'DELETE' });
    if (res.ok) {
        showToast("Deleted!");
        loadProducts();
    }
}

// --- ORDER MANAGEMENT ---
const orderForm = document.getElementById('order-form');
const oProduct = document.getElementById('o-product');
const oQty = document.getElementById('o-quantity');
const oTotal = document.getElementById('o-total-display');

async function populateProductDropdown() {
    const res = await fetch('/api/products');
    products = await res.json();
    oProduct.innerHTML = '<option value="" disabled selected>Select a product...</option>' + 
        products.map(p => `<option value="${p.id}" data-price="${p.price}">${p.name} ($${p.price})</option>`).join('');
}

function updateOrderTotal() {
    const selected = oProduct.options[oProduct.selectedIndex];
    const price = selected ? parseFloat(selected.getAttribute('data-price')) : 0;
    const qty = parseInt(oQty.value) || 0;
    oTotal.innerText = `$${(price * qty).toFixed(2)}`;
}

oProduct.onchange = updateOrderTotal;
oQty.oninput = updateOrderTotal;

orderForm.onsubmit = async (e) => {
    e.preventDefault();
    const selected = oProduct.options[oProduct.selectedIndex];
    const data = {
        productId: oProduct.value,
        productName: selected.text.split(' ($')[0],
        customer: document.getElementById('o-customer').value,
        phone: document.getElementById('o-phone').value,
        address: document.getElementById('o-address').value,
        quantity: oQty.value,
        total: (parseFloat(selected.getAttribute('data-price')) * parseInt(oQty.value))
    };

    const res = await fetch('/api/orders', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify(data)
    });
    const result = await res.json();

    if (res.ok) {
        showToast("Order placed!");
        orderForm.reset();
        oTotal.innerText = "$0.00";
    } else {
        showToast(result.error || "Order failed", true);
    }
};

async function loadOrders() {
    const res = await fetch('/api/orders');
    orders = await res.json();
    renderOrders();
}

function renderOrders() {
    const search = document.getElementById('o-search').value.toLowerCase();
    const filter = document.getElementById('o-filter').value;
    const tbody = document.getElementById('orders-table-body');

    const filtered = orders.filter(o => {
        const matchesSearch = o.customer.toLowerCase().includes(search) || o.phone.includes(search);
        const matchesFilter = filter === 'All' || o.status === filter;
        return matchesSearch && matchesFilter;
    });

    tbody.innerHTML = filtered.map(o => `
        <tr>
            <td><strong>#${o.id}</strong></td>
            <td>
                <div style="font-weight: 600">${o.customer}</div>
                <div style="font-size: 13px; color: var(--text-dim)">${o.phone}</div>
            </td>
            <td>${o.productName}</td>
            <td>${o.quantity}</td>
            <td><strong style="color: var(--accent)">$${parseFloat(o.total).toFixed(2)}</strong></td>
            <td><span class="badge ${getStatusClass(o.status)}">${o.status}</span></td>
            <td>
                <select onchange="updateOrderStatus('${o.id}', this.value)" style="padding: 4px; font-size: 12px; border:none; background: #334155; color: #fff; border-radius: 4px;">
                    <option value="New" ${o.status === 'New' ? 'selected' : ''}>New</option>
                    <option value="In Progress" ${o.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                    <option value="Delivered" ${o.status === 'Delivered' ? 'selected' : ''}>Delivered</option>
                    <option value="Cancelled" ${o.status === 'Cancelled' ? 'selected' : ''}>Cancelled</option>
                </select>
            </td>
            <td style="font-size: 13px; color: var(--text-dim)">${o.date}</td>
        </tr>
    `).join('');
}

function getStatusClass(status) {
    if (status === 'New') return 'badge-blue';
    if (status === 'In Progress') return 'badge-yellow';
    if (status === 'Delivered') return 'badge-green';
    if (status === 'Cancelled') return 'badge-red';
    return '';
}

async function updateOrderStatus(id, status) {
    const res = await fetch(`/api/orders/${id}/status`, {
        method: 'PUT',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({ status })
    });
    if (res.ok) {
        showToast("Status updated!");
        const order = orders.find(o => o.id === id);
        if (order) order.status = status;
        renderOrders();
    }
}

document.getElementById('o-search').oninput = renderOrders;
document.getElementById('o-filter').onchange = renderOrders;

// Initial navigation auto-call
if (document.getElementById('main-content')) {
    updateDashboardStats();
}
