const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const cookieParser = require('cookie-parser');
const ejs = require('ejs');
const Category = require('../models/Category');
const navigationCategories = require('../middlewares/navigationCategories');
const categoryController = require('../controllers/categoryController');
const db = require('../config/db');

const rows = [
    { name: 'Food & Water', slug: 'food-water', is_featured: 1 },
    { name: 'Industrial', slug: 'industrial', is_featured: 0 },
];

test('signed navigation cookie is reused until expiry, and invalid cookies reload the database', async (t) => {
    const getNavigation = t.mock.method(Category, 'getNavigation', async () => rows);
    const app = express();
    app.use(cookieParser('test-session-secret'));
    app.get('/expired', (req, res) => {
        res.cookie('ibc_navigation_categories', { expires: Date.now() - 1, categories: [] }, { signed: true });
        res.end();
    });
    app.use((req, res, next) => { res.locals.layout = 'layouts/public'; next(); });
    app.use(navigationCategories);
    app.get('/', (req, res) => res.json(res.locals.navigationCategories));
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}`;

    const first = await fetch(url);
    assert.deepEqual(await first.json(), [
        { name: 'Food & Water', slug: 'food-water', featured: true },
        { name: 'Industrial', slug: 'industrial', featured: false },
    ]);
    const setCookie = first.headers.get('set-cookie');
    assert.match(setCookie, /Max-Age=900/);
    assert.match(setCookie, /HttpOnly/i);
    assert.match(setCookie, /SameSite=Lax/i);
    const cookie = setCookie.split(';')[0];
    const cached = await fetch(url, { headers: { Cookie: cookie } });
    assert.deepEqual(await cached.json(), [
        { name: 'Food & Water', slug: 'food-water', featured: true },
        { name: 'Industrial', slug: 'industrial', featured: false },
    ]);
    assert.equal(getNavigation.mock.callCount(), 1);
    assert.equal(cached.headers.get('set-cookie'), null);

    const tampered = await fetch(url, { headers: { Cookie: cookie + 'x' } });
    assert.equal((await tampered.json())[0].name, 'Food & Water');
    assert.equal(getNavigation.mock.callCount(), 2);

    const expired = await fetch(url + '/expired');
    const expiredCookie = expired.headers.get('set-cookie').split(';')[0];
    await fetch(url, { headers: { Cookie: expiredCookie } });
    assert.equal(getNavigation.mock.callCount(), 3);
});

test('database navigation is shared by header, mobile menu, and footer', async () => {
    const categories = [
        { name: 'Food & Water', slug: 'food-water', featured: true },
        { name: 'Industrial', slug: 'industrial', featured: false },
    ];
    const data = {
        navigationCategories: categories, path: '/categories/food-water',
        settings: { contact_number: '923001234567', contact_email: 'test@example.com' },
        year: 2027,
    };
    const header = await ejs.renderFile(path.join(__dirname, '../views/public/partials/_header.ejs'), data);
    const footer = await ejs.renderFile(path.join(__dirname, '../views/public/partials/_footer.ejs'), data);
    assert.equal((header.match(/href="\/categories\/food-water"/g) || []).length, 2);
    assert.equal((header.match(/href="\/categories\/industrial"/g) || []).length, 2);
    assert.match(header, /Food &amp; Water/);
    assert.match(footer, /href="\/categories\/food-water" class="ibc-active"/);
    assert.doesNotMatch(footer, /\/categories\/industrial/);
    assert.doesNotMatch(footer, /\/categories\/water-ibc-tanks/);

    const empty = await ejs.renderFile(path.join(__dirname, '../views/public/partials/_header.ejs'), {
        ...data, navigationCategories: [],
    });
    assert.doesNotMatch(empty, /More Categories|ibc-mobile-categories/);
});

test('category query failures reach the error handler', async (t) => {
    const failure = new Error('database unavailable');
    t.mock.method(Category, 'getNavigation', async () => { throw failure; });
    let forwarded;
    await navigationCategories({
        method: 'GET', path: '/', signedCookies: {}, accepts: () => true,
    }, { locals: { layout: 'layouts/public' } }, error => { forwarded = error; });
    assert.equal(forwarded, failure);
});

test('oversized navigation remains complete and bypasses the cookie', async (t) => {
    const largeRows = Array.from({ length: 100 }, (_, index) => ({
        name: `Category ${index} ${'x'.repeat(50)}`, slug: `category-${index}`, is_featured: 0,
    }));
    t.mock.method(Category, 'getNavigation', async () => largeRows);
    const warning = t.mock.method(console, 'warn', () => {});
    let cleared = false;
    let forwarded = false;
    const res = {
        locals: { layout: 'layouts/public' },
        cookie() { assert.fail('oversized navigation must not be stored in a cookie'); },
        clearCookie() { cleared = true; },
    };
    await navigationCategories({
        method: 'GET', path: '/', signedCookies: {}, accepts: () => true,
    }, res, error => { assert.ifError(error); forwarded = true; });
    assert.equal(res.locals.navigationCategories.length, largeRows.length);
    assert.equal(cleared, true);
    assert.equal(forwarded, true);
    assert.equal(warning.mock.callCount(), 1);
});

test('non-public requests do not fetch navigation categories', async (t) => {
    const query = t.mock.method(Category, 'getNavigation', async () => rows);
    for (const [method, requestPath, layout] of [
        ['POST', '/', 'layouts/public'],
        ['GET', '/admin/categories', 'layouts/admin'],
        ['GET', '/api/ai', 'layouts/public'],
        ['GET', '/search/suggest', 'layouts/public'],
    ]) {
        let nextCalled = false;
        await navigationCategories({
            method, path: requestPath, accepts: () => true,
        }, { locals: { layout } }, () => { nextCalled = true; });
        assert.equal(nextCalled, true);
    }
    assert.equal(query.mock.callCount(), 0);
});

test('admin category form saves featured state on create and update', async (t) => {
    const create = t.mock.method(Category, 'create', async () => ({ id: 7 }));
    const update = t.mock.method(Category, 'update', async () => ({}));
    t.mock.method(Category, 'syncFeatures', async () => {});
    t.mock.method(Category, 'syncApplications', async () => {});
    t.mock.method(Category, 'syncFaqs', async () => {});
    const req = {
        body: { name: 'Tank', is_active: '1', is_featured: '1' },
        params: { categoryId: '7' },
        get: () => 'application/x-www-form-urlencoded',
        flash() {},
    };
    const res = { redirect() {} };
    await categoryController.create(req, res);
    assert.equal(create.mock.calls[0].arguments[0].is_featured, 1);
    req.body = { name: 'Tank', is_active: '1' };
    await categoryController.update(req, res);
    assert.equal(update.mock.calls[0].arguments[1].is_featured, 0);

    const form = await ejs.renderFile(path.join(__dirname, '../views/admin/category/_form.ejs'), {
        category: { is_featured: 1 }, formAction: '/admin/categories/7/update',
    });
    assert.match(form, /name="is_featured" value="1" checked/);
});

test('category model stores featured state and queries active navigation only', async (t) => {
    const execute = t.mock.method(db, 'execute', async (sql) => {
        if (sql.startsWith('INSERT')) return [{ insertId: 7 }];
        if (sql.startsWith('SELECT *')) return [[{ id: 7 }]];
        if (sql.startsWith('SELECT name')) return [rows];
        return [{}];
    });
    await Category.create({ name: 'Tank', is_featured: 1 });
    assert.match(execute.mock.calls[0].arguments[0], /is_featured/);
    assert.equal(execute.mock.calls[0].arguments[1].at(-1), 1);
    await Category.update(7, { name: 'Tank', is_featured: 0 });
    assert.deepEqual(execute.mock.calls[2].arguments[1].slice(-2), [0, 7]);
    assert.deepEqual(await Category.getNavigation(), rows);
    assert.match(execute.mock.calls[3].arguments[0], /WHERE is_active = 1/);
});
