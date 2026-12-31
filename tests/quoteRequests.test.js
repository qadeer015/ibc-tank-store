const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const ejs = require('ejs');
const db = require('../config/db');
const Setting = require('../models/Setting');
const quoteRoutes = require('../routes/quoteRoutes');
const quoteController = require('../controllers/quoteController');

test('submitting a quote request saves the product details', async t => {
    const originals = { execute: db.execute, all: Setting.all };
    const inserts = [];
    db.execute = async (sql, params) => { inserts.push(params); return [{}]; };
    Setting.all = async () => [];
    t.after(() => { db.execute = originals.execute; Setting.all = originals.all; });

    const flashes = [];
    const app = express();
    app.use(express.urlencoded({ extended: true }));
    app.use((req, res, next) => { req.flash = type => flashes.push(type); next(); });
    app.use(quoteRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));

    await fetch(`http://127.0.0.1:${server.address().port}/submit`, {
        method: 'POST',
        redirect: 'manual',
        body: new URLSearchParams({ name: ' Ali ', phone: '03001234567', product_type: 'Blue Tank', quantity: '3' }),
    });

    assert.deepEqual(flashes, ['success']);
    assert.deepEqual(inserts, [['Ali', '03001234567', 'Quote Request - Blue Tank', null, 'Blue Tank', 3, null]]);
});

test('admin quote page shows older requests and escapes customer input', async t => {
    const originalExecute = db.execute;
    db.execute = async () => [[{
        id: 5, name: '<script>x</script>', contact_no: '0300 1234567', message: 'Quote Request - Old Tank',
        product_type: null, status: 'new', created_at: '2026-01-02T10:00:00Z',
    }]];
    t.after(() => { db.execute = originalExecute; });

    let locals;
    await quoteController.adminList({}, { render: (view, data) => { locals = data; } });
    const html = await ejs.renderFile(path.join(__dirname, '../views/admin/quotes/index.ejs'), locals);

    assert.ok(html.includes('<td>Old Tank</td>'));
    assert.ok(html.includes('https://wa.me/923001234567'));
    assert.ok(!html.includes('<script>x'));
});
