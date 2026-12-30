const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const express = require('express');
const cookieParser = require('cookie-parser');
const ejs = require('ejs');
const Setting = require('../models/Setting');
const Contact = require('../models/Contact');
const emailService = require('../api/emailService');
const settingsMiddleware = require('../middlewares/settings');
const settingsController = require('../controllers/settingsController');

const legacyRows = [
    { key: 'contact_number', value: '03001234567' },
    { key: 'price_currency', value: 'PKR' },
    { key: 'restrict_for_payment', value: 'true' },
    { key: 'notification_endpoint', value: 'sensitive-webhook' },
    { key: 'tinymce_api_key', value: 'sensitive-editor-key' },
    { key: 'unknown_secret', value: 'sensitive-unknown' },
];

test('legacy cookies are ignored and cleared, and view settings are allowlisted', async (t) => {
    t.mock.method(Setting, 'all', async () => legacyRows);
    const app = express();
    app.use(cookieParser());
    app.use(settingsMiddleware);
    app.get('/', (req, res) => res.json(res.locals.settings));
    const server = app.listen(0, '127.0.0.1');
    await new Promise((resolve) => server.once('listening', resolve));
    t.after(() => new Promise((resolve) => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}/`;

    const response = await fetch(url, { headers: { Cookie: 'ibc_tank_store_settings=untrusted-old-token' } });
    assert.deepEqual(await response.json(), {
        price_currency: 'PKR',
        contact_number: '03001234567',
        restrict_for_payment: true,
    });
    const cleared = response.headers.get('set-cookie');
    assert.match(cleared, /ibc_tank_store_settings=;/);
    assert.match(cleared, /Expires=Thu, 01 Jan 1970/i);
    assert.doesNotMatch(cleared, /untrusted-old-token|sensitive-/);
    const fresh = await fetch(url);
    assert.equal(fresh.headers.get('set-cookie'), null);
});

test('settings failures propagate rather than disabling restrictions', async (t) => {
    const failure = new Error('database unavailable');
    t.mock.method(Setting, 'all', async () => { throw failure; });
    let forwarded;
    await settingsMiddleware({ cookies: {} }, { locals: {} }, (error) => { forwarded = error; });
    assert.equal(forwarded, failure);
});

test('admin settings neither render nor save integration credentials', async (t) => {
    t.mock.method(Setting, 'all', async () => legacyRows);
    let locals;
    await settingsController.getSettingsPage({}, {
        render(view, data) { locals = data; },
    });
    assert.equal(locals.settings.notification_endpoint, undefined);
    assert.equal(locals.settings.tinymce_api_key, undefined);
    const html = await ejs.renderFile(path.join(__dirname, '../views/admin/settings.ejs'), {
        ...locals, user: { role: 'developer' },
    });
    assert.doesNotMatch(html, /sensitive-webhook|sensitive-editor-key|name="notification_endpoint"|name="tinymce_api_key"/);
    assert.doesNotMatch(html, /discord|name="notification_method"/i);
    assert.match(html, /notifications are sent to the contact email address/i);

    const upsert = t.mock.method(Setting, 'upsert', async () => {});
    await settingsController.saveSettings({
        body: { notification_endpoint: 'injected-webhook', tinymce_api_key: 'injected-key', notification_method: 'discord', price_currency: 'PKR' },
    }, { redirect() {} });
    assert.ok(upsert.mock.callCount() > 0);
    assert.ok(upsert.mock.calls.every((call) => !['notification_endpoint', 'tinymce_api_key', 'notification_method'].includes(call.arguments[0])));
});

test('enabled contact notifications use email regardless of the legacy method', async (t) => {
    let rows;
    t.mock.method(Setting, 'all', async () => rows);
    t.mock.method(Contact, 'create', async () => ({ id: 1 }));
    const send = t.mock.method(emailService, 'sendEmail', async () => {});
    const controller = require('../controllers/contactController');
    const req = {
        body: {
            name: 'Ali Khan', email: 'ali@example.com', contact_no: '03001234567',
            city: 'Lahore', subject: 'Tank inquiry', message: 'Please send details.',
        },
        flash() {},
        get() { return '/contact'; },
    };
    const res = { redirect() {} };
    for (const method of ['discord', 'email', null]) {
        rows = [
            { key: 'notify_contact_submission', value: 'true' },
            { key: 'contact_email', value: 'notifications@example.com' },
            ...(method ? [{ key: 'notification_method', value: method }] : []),
        ];
        await controller.submit(req, res);
    }
    assert.equal(send.mock.callCount(), 3);
    assert.ok(send.mock.calls.every((call) => call.arguments[0].to === 'notifications@example.com'));
    rows = [{ key: 'notify_contact_submission', value: 'false' }];
    await controller.submit(req, res);
    assert.equal(send.mock.callCount(), 3);
});

test('admin editor uses the configured browser key and reports when it is missing', async () => {
    const layout = path.join(__dirname, '../views/layouts/admin.ejs');
    const locals = {
        body: '', title: 'Settings', path: '/admin/settings', settings: {},
        user: { role: 'developer', name: 'Test' }, year: 2026,
        viewPage: 'settings', productImages: [],
    };
    const configured = await ejs.renderFile(layout, { ...locals, tinyMceApiKey: 'test-editor-key' });
    assert.match(configured, /cdn\.tiny\.cloud\/1\/test-editor-key\/tinymce/);
    assert.doesNotMatch(configured, /rich text editor is unavailable/);
    const missing = await ejs.renderFile(layout, locals);
    assert.doesNotMatch(missing, /cdn\.tiny\.cloud\/1\//);
    assert.match(missing, /rich text editor is unavailable/);

    const reply = await ejs.renderFile(path.join(__dirname, '../views/admin/contact/reply.ejs'), {
        contact: { id: 1, name: 'Test', email: 'test@example.com', message: 'Hello' },
    });
    assert.doesNotMatch(reply, /cdn\.tiny\.cloud/);
    assert.match(reply, /document\.getElementById\('reply_message'\)\.value/);
});
