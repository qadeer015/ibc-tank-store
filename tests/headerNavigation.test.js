const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const ejs = require('ejs');

const header = path.join(__dirname, '../views/public/partials/_header.ejs');
const settings = { contact_number: '923001234567', contact_email: 'test@example.com' };
const navigationCategories = [
    { name: 'Water Tanks', slug: 'water-ibc-tanks', featured: true },
    { name: 'Chemical Tanks', slug: 'chemical-ibc-tanks', featured: true },
    { name: 'Food Grade', slug: 'food-grade-ibc-tanks', featured: true },
    { name: 'Used IBC Tanks', slug: 'used-ibc-tanks', featured: true },
    { name: 'Fertilizer IBC Tanks', slug: 'fertilizer-ibc-tanks', featured: false },
    { name: 'Diesel Storage Tanks', slug: 'diesel-storage-tanks', featured: false },
];

test('header renders product navigation and usable search forms without JavaScript', async () => {
    const html = await ejs.renderFile(header, { settings, navigationCategories, path: '/categories/water-ibc-tanks', searchQuery: 'water & tanks', cartCount: 2 });
    for (const href of ['/products', '/categories/water-ibc-tanks', '/categories/chemical-ibc-tanks',
        '/categories/food-grade-ibc-tanks', '/categories/used-ibc-tanks',
        '/categories/fertilizer-ibc-tanks', '/categories/diesel-storage-tanks', '/contact-us', '/cart']) {
        assert.ok(html.includes(`href="${href}"`), `missing ${href}`);
    }
    assert.match(html, /<details class="ibc-mobile-drawer"/);
    assert.match(html, /<details class="ibc-mobile-categories"/);
    assert.match(html, /<details class="ibc-category-dropdown"/);
    assert.equal((html.match(/<form action="\/search" method="GET"/g) || []).length, 2);
    assert.equal((html.match(/name="q"[^>]*value="water &amp; tanks"/g) || []).length, 2);
    assert.doesNotMatch(html, /type="submit"[^>]*disabled/);
    assert.match(html, /href="\/categories\/water-ibc-tanks" aria-current="page"/);
    assert.match(html, /aria-label="Cart, 2 items"/);
    assert.doesNotMatch(html, /href="\/(?:about-us|uses-of-ibc-tanks)"/);
    assert.match(html, /id="ibcMobileSearchToggle"[^>]*aria-expanded="false"[^>]*hidden/);
    assert.match(html, /id="ibcMobileSearchForm" role="search"/);
});

test('mobile search toggles and scroll direction hides and restores the main row', () => {
    const listeners = {};
    const attributes = {};
    const classes = new Set();
    const input = { focus() { document.activeElement = input; }, matches() { return true; } };
    const form = { hidden: false };
    const button = {
        hidden: true,
        setAttribute(name, value) { attributes[name] = value; },
        addEventListener(type, handler) { listeners[type] = handler; },
    };
    const menu = { open: false };
    const main = { contains(element) { return element === input; } };
    const header = {
        querySelector() { return main; },
        classList: {
            remove(name) { classes.delete(name); },
            toggle(name, enabled) { if (enabled) classes.add(name); else classes.delete(name); },
        },
    };
    const elements = {
        ibcHeader: header, ibcMobileMenu: menu, ibcMobileSearchToggle: button,
        ibcMobileSearchForm: form, ibcMobileSearchInput: input,
    };
    const document = {
        activeElement: null,
        getElementById(id) { return elements[id]; },
    };
    const window = { scrollY: 0, addEventListener(type, handler) { listeners[type] = handler; } };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/js/header.js'), 'utf8'), { document, window });

    assert.equal(form.hidden, true);
    assert.equal(button.hidden, false);
    listeners.click();
    assert.equal(form.hidden, false);
    assert.equal(attributes['aria-expanded'], 'true');
    assert.equal(document.activeElement, input);
    listeners.click();
    assert.equal(form.hidden, true);
    assert.equal(attributes['aria-expanded'], 'false');
    document.activeElement = null;

    window.scrollY = 100;
    listeners.scroll();
    assert.ok(classes.has('ibc-header-main-hidden'));
    window.scrollY = 95;
    listeners.scroll();
    assert.ok(classes.has('ibc-header-main-hidden'));
    window.scrollY = 91;
    listeners.scroll();
    assert.ok(!classes.has('ibc-header-main-hidden'));
    menu.open = true;
    window.scrollY = 120;
    listeners.scroll();
    assert.ok(!classes.has('ibc-header-main-hidden'));
    menu.open = false;
    document.activeElement = input;
    window.scrollY = 150;
    listeners.scroll();
    assert.ok(!classes.has('ibc-header-main-hidden'));
    document.activeElement = null;
    window.scrollY = 200;
    listeners.scroll();
    assert.ok(classes.has('ibc-header-main-hidden'));
    window.scrollY = 0;
    listeners.scroll();
    assert.ok(!classes.has('ibc-header-main-hidden'));
});

test('signed-in users retain dashboard and sign-out actions in both menus', async () => {
    const html = await ejs.renderFile(header, {
        settings,
        user: { name: 'Admin User', email: 'admin@example.com', role: 'admin' },
    });
    assert.equal((html.match(/href="\/admin\/dashboard"/g) || []).length, 2);
    assert.equal((html.match(/action="\/auth\/logout"/g) || []).length, 2);
});
