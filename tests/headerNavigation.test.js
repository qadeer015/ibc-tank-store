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
        '/categories/fertilizer-ibc-tanks', '/categories/diesel-storage-tanks', '/cart']) {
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
    assert.equal((html.match(/aria-label="Cart, 2 items"/g) || []).length, 2);
    assert.match(html, /class="ibc-cart-icon">[\s\S]*?bi-cart-fill[\s\S]*?<span>Cart<\/span>/);
    assert.doesNotMatch(html, /href="\/(?:about-us|uses-of-ibc-tanks)"/);
    assert.match(html, /id="ibcMobileSearchToggle"[^>]*aria-expanded="false"[^>]*hidden/);
    assert.match(html, /id="ibcMobileSearchForm" role="search"/);
});

test('header WhatsApp actions use the configured number on desktop and mobile', async () => {
    for (const number of ['0300 1234567', '+92 300 1234567']) {
        const html = await ejs.renderFile(header, { settings: { ...settings, contact_number: number } });
        const links = html.match(/<a href="https:\/\/wa\.me\/923001234567\?text=[^"]+" class="ibc-(?:mobile|btn)[^"]*" target="_blank" rel="noopener noreferrer">/g);
        assert.equal(links.length, 2);
        assert.doesNotMatch(html, /Get a Quote/);
    }
});

test('homepage hero links to the product categories and best sellers sections', async () => {
    const html = await ejs.renderFile(path.join(__dirname, '../views/public/home.ejs'), { categories: [], settings });
    const hero = html.match(/<section class="ibc-hero"[\s\S]*?<\/section>/)[0];
    assert.match(hero, /href="#home-categories"[^>]*>[\s\S]*?Categories\s*<\/a>/);
    assert.match(hero, /href="#home-products"[^>]*>[\s\S]*?Products\s*<\/a>/);
    assert.doesNotMatch(hero, /Get Free Quote|WhatsApp Now/);
    assert.match(html, /<section id="home-categories"[^>]*>[\s\S]*?Our Product Categories/);
    assert.match(html, /<section id="home-products"[^>]*>[\s\S]*?Best Selling Products/);
});

test('mobile drawer contains account and cart actions while the main row retains search', async () => {
    const html = await ejs.renderFile(header, { settings, navigationCategories, cartCount: 3 });
    const drawer = html.match(/<nav class="ibc-mobile-menu"[\s\S]*?<\/nav>/)[0];
    const mainActions = html.match(/<div class="ibc-header-actions ibc-desktop-actions">[\s\S]*?<\/div>/)[0];
    assert.match(drawer, /class="ibc-mobile-menu-account ibc-header-actions"/);
    assert.match(drawer, /showAuthModal\(\)/);
    assert.match(drawer, /ibcMobileMenu'\)\.open = false/);
    assert.match(drawer, /href="\/cart"[^>]*aria-label="Cart, 3 items"/);
    assert.match(mainActions, /id="ibcMobileSearchToggle"/);
    assert.doesNotMatch(drawer, /id="ibcMobileSearchToggle"/);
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
    const drawer = html.match(/<nav class="ibc-mobile-menu"[\s\S]*?<\/nav>/)[0];
    assert.match(drawer, /<summary class="ibc-user-btn">/);
    assert.match(drawer, /href="\/admin\/dashboard"/);
    assert.match(drawer, /action="\/auth\/logout"/);
    assert.match(html, /<summary class="ibc-user-btn">[\s\S]*?bi-person-fill[\s\S]*?Account\s*<\/summary>/);
    assert.doesNotMatch(html.match(/<summary class="ibc-user-btn">[\s\S]*?<\/summary>/)[0], /bi-chevron-down/);

    const withPhoto = await ejs.renderFile(header, {
        settings,
        user: { name: 'Admin User', role: 'admin', profile_photo: '/profile.jpg' },
    });
    const account = withPhoto.match(/<summary class="ibc-user-btn">[\s\S]*?<\/summary>/)[0];
    assert.match(account, /<img src="\/profile.jpg" alt="" class="ibc-avatar">/);
    assert.doesNotMatch(account, /bi-person-fill|bi-chevron-down/);
});
