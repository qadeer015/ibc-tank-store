const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');

const settings = { contact_number: '923001234567', contact_email: 'test@example.com' };
const pages = [
    ['faq', 'Frequently Asked Questions', 'Product Questions'],
    ['shipping-and-delivery', 'Shipping & Delivery', 'Our Delivery Process'],
    ['privacy', 'Privacy Policy', 'Information We Collect'],
    ['terms', 'Terms and Conditions', 'General Terms'],
];

test('information pages render the shared page layout and retain their content', async () => {
    for (const [page, title, content] of pages) {
        const html = await ejs.renderFile(path.join(__dirname, '../views/public/pages', `${page}.ejs`), { settings });
        assert.match(html, /<section class="ibc-page-hero">/);
        assert.match(html, /<div class="ibc-breadcrumb"><a href="\/">Home<\/a>/);
        assert.ok(html.includes(`<h1>${title}</h1>`));
        assert.match(html, /<section class="ibc-section ibc-info-page">/);
        assert.ok(html.includes(content));
        assert.ok(html.includes(settings.contact_email));
    }
});

test('FAQ and delivery accordion buttons describe their existing panels', async () => {
    for (const page of ['faq', 'shipping-and-delivery']) {
        const html = await ejs.renderFile(path.join(__dirname, '../views/public/pages', `${page}.ejs`), { settings });
        const buttons = [...html.matchAll(/<button class="accordion-button([^"]*)"[^>]*data-bs-target="#([^"]+)"[^>]*aria-expanded="(true|false)"[^>]*aria-controls="([^"]+)"/g)];
        assert.equal(buttons.length, page === 'faq' ? 6 : 3);
        for (const [, classes, target, expanded, controls] of buttons) {
            assert.equal(controls, target);
            assert.equal(expanded, classes.includes('collapsed') ? 'false' : 'true');
            assert.ok(html.includes(`id="${target}"`));
        }
    }
});
