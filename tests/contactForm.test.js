const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const ejs = require('ejs');
const { readContactInput } = require('../utils/contactInput');
const Contact = require('../models/Contact');
const db = require('../config/db');
const Setting = require('../models/Setting');
const controller = require('../controllers/contactController');

const valid = {
    name: 'Ali Khan',
    email: 'ali@example.com',
    contact_no: '03001234567',
    city: 'Lahore',
    subject: 'Tank inquiry',
    message: 'Please send details.',
};

test('contact page has required, bounded fields and no map or business hours', async () => {
    const html = await ejs.renderFile(path.join(__dirname, '../views/public/pages/contact.ejs'), {
        settings: { contact_number: '03001234567', contact_email: 'info@example.com' },
    });
    for (const name of Object.keys(valid)) {
        assert.match(html, new RegExp(`<\\w+[^>]*name="${name}"[^>]*required`));
    }
    for (const [name, min, max] of [['name', 2, 255], ['contact_no', 10, 13]]) {
        assert.match(html, new RegExp(`name="${name}"[^>]*minlength="${min}"[^>]*maxlength="${max}"`));
    }
    for (const [name, max] of [['subject', 200], ['message', 5000]]) {
        const field = html.match(new RegExp(`<\\w+[^>]*name="${name}"[^>]*>`))[0];
        assert.match(field, new RegExp(`maxlength="${max}"`));
        assert.doesNotMatch(field, /minlength=/);
    }
    assert.match(html, /href="tel:03001234567"/);
    assert.doesNotMatch(html, /Pakistani number, e\.g\./);
    assert.doesNotMatch(html, /google\.com\/maps|<iframe|Mon-Sat: 9AM|after-hours inquiries/i);
    assert.match(html, /New Bilal Gunj Scheme/);
});

test('shared header hides business hours on the contact page only', async () => {
    const header = path.join(__dirname, '../views/public/partials/_header.ejs');
    const settings = { contact_number: '03001234567', contact_email: 'info@example.com' };
    assert.doesNotMatch(await ejs.renderFile(header, { settings, path: '/contact' }), /Mon-Sat: 9AM - 6PM/);
    assert.match(await ejs.renderFile(header, { settings, path: '/' }), /Mon-Sat: 9AM - 6PM/);
});

test('phone status and character counts update as the user types', async () => {
    const html = await ejs.renderFile(path.join(__dirname, '../views/public/pages/contact.ejs'), {
        settings: { contact_number: '03001234567', contact_email: 'info@example.com' },
    });
    const elements = {};
    for (const id of ['contact-phone', 'contact-phone-status', 'contact-subject', 'contact-subject-count', 'contact-message', 'contact-message-count']) {
        elements[id] = {
            value: '', textContent: '', className: '', hidden: true, attributes: {},
            addEventListener(type, callback) { this[type] = callback; },
            setAttribute(name, value) { this.attributes[name] = value; },
            removeAttribute(name) { delete this.attributes[name]; },
        };
    }
    const phone = elements['contact-phone'];
    Object.defineProperty(phone, 'validity', {
        get() { return { valid: /^(\+92\d{10}|03\d{9}|0\d{9})$/.test(this.value) }; },
    });
    const subject = elements['contact-subject'];
    const message = elements['contact-message'];
    subject.maxLength = 200;
    message.maxLength = 5000;
    vm.runInNewContext(html.match(/<script>([\s\S]*?)<\/script>/)[1], {
        document: { getElementById: (id) => elements[id] },
    });
    const status = elements['contact-phone-status'];
    assert.equal(status.textContent, '');
    assert.equal(elements['contact-subject-count'].textContent, '0 / 200 characters');
    assert.equal(elements['contact-message-count'].textContent, '0 / 5000 characters');
    assert.equal(elements['contact-subject-count'].hidden, false);
    phone.value = '0300';
    phone.input();
    assert.equal(status.textContent, 'Invalid phone number');
    assert.equal(phone.attributes['aria-invalid'], 'true');
    phone.value = '+923001234567';
    phone.input();
    assert.equal(status.textContent, 'Valid phone number');
    assert.equal(phone.attributes['aria-invalid'], 'false');
    phone.value = '';
    phone.input();
    assert.equal(status.textContent, '');
    assert.equal(phone.attributes['aria-invalid'], undefined);
    subject.value = 'a'.repeat(200);
    subject.input();
    message.value = 'hello';
    message.input();
    assert.equal(elements['contact-subject-count'].textContent, '200 / 200 characters');
    assert.equal(elements['contact-message-count'].textContent, '5 / 5000 characters');
});

test('contact validation trims input, enforces boundaries and rejects malformed fields', () => {
    assert.equal(readContactInput({ ...valid, name: '  Ali  ', contact_no: '+923001234567' }).value.name, 'Ali');
    assert.deepEqual(readContactInput(valid).errors, []);
    for (const [field, values] of Object.entries({
        name: [' ', 'x'.repeat(256)],
        email: ['', 'not-an-email', `${'x'.repeat(250)}@example.com`],
        contact_no: ['1234567890', '030012345678', '+92300123456'],
        city: ['', 'x'.repeat(101)],
        subject: [' ', 'x'.repeat(201)],
        message: [' ', 'x'.repeat(5001)],
    })) {
        for (const value of values) {
            assert.notEqual(readContactInput({ ...valid, [field]: value }).errors.length, 0, `${field}: ${value.length}`);
        }
    }
    assert.deepEqual(readContactInput({ ...valid, name: 'ab', subject: 'x', message: 'x', contact_no: '0123456789' }).errors, []);
    assert.deepEqual(readContactInput({ ...valid, name: 'x'.repeat(255), subject: 'x'.repeat(200), message: 'x'.repeat(5000) }).errors, []);
    assert.ok(readContactInput({ ...valid, name: ['Ali'] }).errors.length);
});

test('submission rejects invalid input and saves city and subject for valid input', async (t) => {
    const create = t.mock.method(Contact, 'create', async (...args) => ({ id: 1, args }));
    t.mock.method(Setting, 'all', async () => []);
    function response(body) {
        const flashes = [];
        const req = { body, flash: (type, message) => flashes.push({ type, message }), get: () => '/contact' };
        const res = { redirect: t.mock.fn() };
        return { req, res, flashes };
    }
    const invalid = response({ ...valid, city: ' ' });
    await controller.submit(invalid.req, invalid.res);
    assert.equal(create.mock.callCount(), 0);
    assert.equal(invalid.flashes[0].type, 'error');
    assert.equal(invalid.res.redirect.mock.calls[0].arguments[0], '/contact');

    const accepted = response({ ...valid, subject: '  Tank inquiry  ' });
    await controller.submit(accepted.req, accepted.res);
    assert.deepEqual(create.mock.calls[0].arguments, [
        valid.name, valid.email, valid.message, valid.contact_no, valid.city, valid.subject,
    ]);
    assert.equal(accepted.flashes[0].type, 'success');
});

test('contact records include city and subject in the database insert', async (t) => {
    const execute = t.mock.method(db, 'execute', async (sql) => sql.startsWith('INSERT')
        ? [{ insertId: 7 }]
        : [[{ id: 7, city: valid.city, subject: valid.subject }]]);
    const result = await Contact.create(valid.name, valid.email, valid.message, valid.contact_no, valid.city, valid.subject);
    assert.match(execute.mock.calls[0].arguments[0], /city, subject/);
    assert.deepEqual(execute.mock.calls[0].arguments[1], [
        valid.name, valid.email, valid.message, valid.contact_no, valid.city, valid.subject,
    ]);
    assert.equal(result.city, valid.city);
    assert.equal(result.subject, valid.subject);
});
