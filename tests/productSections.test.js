const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');

test('product information links and visible sections follow the same order', async () => {
    const html = await ejs.renderFile(path.join(__dirname, '../views/public/products/show.ejs'), {
        product: { id: 42, slug: 'tank', name: 'Tank', stock: 5, price: 100, rating: 0, rating_count: 0 },
        productImages: [],
        reviews: [],
        relatedProducts: [],
        siteUrl: 'https://ibctankstore.com',
        settings: { contact_number: '923001234567', price_currency: 'PKR' },
    });
    const nav = html.match(/<nav class="ibc-tab-nav"[\s\S]*?<\/nav>/)[0];
    const links = Array.from(nav.matchAll(/href="#([^"]+)"/g), match => match[1]);
    const sections = Array.from(html.matchAll(/<div class="ibc-tab-content" id="([^"]+)"([^>]*)>/g));

    assert.deepEqual(links, ['overview', 'specifications', 'applications', 'faqs', 'reviews']);
    assert.doesNotMatch(nav, /<i\b/);
    assert.deepEqual(sections.map(match => match[1]), links);
    sections.forEach(match => assert.doesNotMatch(match[2], /display\s*:\s*none|\bhidden\b/i));
});

test('overview shows the formatted description without a separate description section', async () => {
    const html = await ejs.renderFile(path.join(__dirname, '../views/public/products/show.ejs'), {
        product: { id: 42, slug: 'tank', name: 'Tank', stock: 5, price: 100, rating: 0, rating_count: 0, description: '<p>Strong <strong>tank</strong>.</p>' },
        productImages: [],
        reviews: [],
        relatedProducts: [],
        siteUrl: 'https://ibctankstore.com',
        settings: { contact_number: '923001234567', price_currency: 'PKR' },
    });
    const overview = html.match(/<div class="ibc-tab-content" id="overview">[\s\S]*?<\/div>\s*<\/div>/)[0];
    assert.match(overview, /<p>Strong <strong>tank<\/strong>\.<\/p>/);
    assert.equal(html.split('<p>Strong <strong>tank</strong>.</p>').length - 1, 1);
    assert.doesNotMatch(html, /long-description-heading/);
});

test('product quote modal displays the product image and a fallback when absent', async () => {
    const template = path.join(__dirname, '../views/public/partials/modals/_quote-modal.ejs');
    const product = { id: 42, name: 'Tank & Co' };
    const withImage = await ejs.renderFile(template, { product, productImages: ['/tank.jpg'] });
    assert.match(withImage, /<img src="\/tank\.jpg" alt=""/);
    assert.match(withImage, /Tank &amp; Co/);

    const withoutImage = await ejs.renderFile(template, { product, productImages: [] });
    assert.doesNotMatch(withoutImage, /<img\b/);
    assert.match(withoutImage, /bi-box-seam/);
});
