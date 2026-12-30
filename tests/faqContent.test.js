const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const pageRoutes = require('../routes/pageRoutes');

test('FAQ page and structured data describe the current policies', async () => {
    const route = pageRoutes.stack.find((layer) => layer.route && layer.route.path === '/faqs').route;
    let locals;
    route.stack[0].handle({}, { render(view, data) { locals = data; } });

    const settings = { contact_number: '923001234567', contact_email: 'test@example.com' };
    const body = await ejs.renderFile(path.join(__dirname, '../views/public/pages/faq.ejs'), { settings });
    const html = await ejs.renderFile(path.join(__dirname, '../views/layouts/public.ejs'), {
        ...locals, body, settings, year: 2026, NODE_ENV: 'test',
    });
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/g)]
        .map((match) => JSON.parse(match[1]));
    const faq = schemas.find((schema) => schema['@type'] === 'FAQPage');
    assert.ok(faq);
    const answer = (question) => faq.mainEntity.find((item) => item.name === question).acceptedAnswer.text;

    for (const text of [html, JSON.stringify(faq)]) {
        assert.doesNotMatch(text, /credit\/debit|mastercard|free (?:local )?delivery|1 hour|9am\s*[-–]\s*[67]pm|3-5 business days/i);
        assert.match(text, /Delivery charges apply in all cities/i);
        assert.match(text, /phone or WhatsApp for order tracking updates/i);
    }
    assert.match(answer('What payment methods do you accept?'), /cash on delivery.*bank transfers.*JazzCash\/EasyPaisa/i);
    assert.match(body, /previous contents[\s\S]*safety documentation[\s\S]*qualified industrial cleaning professionals/i);
    assert.doesNotMatch(body, /triple rinse|steam clean|air dry|residual odors|professional cleaning services/i);
    assert.match(body, /Self Pickup/i);
});

test('home, terms and payment pages do not advertise free delivery or card payments', async () => {
    const settings = { contact_number: '923001234567', contact_email: 'test@example.com' };
    for (const [file, routePath] of [
        ['home.ejs', '/'],
        ['pages/terms.ejs', '/terms'],
        ['pages/payment.ejs', '/payment-methods'],
    ]) {
        const body = await ejs.renderFile(path.join(__dirname, '../views/public', file), {
            settings, categories: [], latestProducts: [],
        });
        const html = await ejs.renderFile(path.join(__dirname, '../views/layouts/public.ejs'), {
            body, settings, path: routePath, year: 2026, NODE_ENV: 'test',
        });
        assert.doesNotMatch(html, /free (?:local )?delivery|credit\s*(?:\/\s*debit)?\s*cards?|debit\s*cards?|mastercard|visa-logo|unionpay|card payment/i, file);
        assert.doesNotMatch(html, /Mon-Sat: 9AM - 6PM|9AM-6PM|1-2 business hours/i, file);
        if (routePath !== '/payment-methods') assert.match(body, /delivery charges apply in all cities/i);
        if (routePath !== '/') assert.match(body, /cash on delivery[\s\S]*bank transfer[\s\S]*JazzCash[\s\S]*EasyPaisa/i);
    }

    const route = pageRoutes.stack.find((layer) => layer.route && layer.route.path === '/payment-methods').route;
    let locals;
    route.stack[0].handle({}, { render(view, data) { locals = data; } });
    assert.doesNotMatch(locals.metaDescription, /cards?|visa|mastercard/i);
    assert.match(locals.metaDescription, /cash on delivery.*bank transfer.*JazzCash.*EasyPaisa/i);
});
