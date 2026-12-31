const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const Product = require('../models/Product');
const Category = require('../models/Category');
const productController = require('../controllers/productsController');

const layout = path.join(__dirname, '../views/layouts/public.ejs');

function renderLayout(locals) {
    return ejs.renderFile(layout, {
        body: '', user: null, path: '/products?category=2', searchQuery: '',
        success: [], error: [], year: 2026, settings: {}, NODE_ENV: 'test', ...locals,
    });
}

test('product listing canonicalizes filtered URLs to /products', async t => {
    const originals = { getAll: Category.getAll, filter: Product.filter };
    Category.getAll = async () => [];
    Product.filter = async () => [];
    t.after(() => {
        Category.getAll = originals.getAll;
        Product.filter = originals.filter;
    });

    let locals;
    await productController.list(
        { query: { category: '2', sort: 'price_asc' }, baseUrl: '/products', flash: () => [] },
        { render: (view, data) => { locals = data; } },
    );
    const html = await renderLayout(locals);

    assert.ok(html.includes('<link rel="canonical" href="https://ibctankstore.com/products">'));
    assert.ok(html.includes('<meta property="og:url" content="https://ibctankstore.com/products">'));
});

test('pages without a canonical path do not claim to be the homepage', async () => {
    const html = await renderLayout({});

    assert.doesNotMatch(html, /rel="canonical"|property="og:url"/);
});
