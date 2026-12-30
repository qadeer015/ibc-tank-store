const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const ejs = require('ejs');
const express = require('express');
const Review = require('../models/Review');
const reviewsRoutes = require('../routes/reviewsRoutes');

function renderReviews(user, reviews) {
    return ejs.renderFile(path.join(__dirname, '../views/public/products/show.ejs'), {
        product: { id: 42, slug: 'tank', name: 'Tank', stock: 5, price: 100, rating: 5, rating_count: reviews.length },
        productImages: [],
        reviews,
        relatedProducts: [],
        siteUrl: 'https://ibctankstore.com',
        user,
        settings: { contact_number: '923001234567', price_currency: 'PKR' },
    });
}

test('reviews precede rating breakdown, with reply forms only for admins', async () => {
    const reviews = [{
        id: 9, nickname: 'Customer', rating: 5, review: 'Great tank',
        created_at: '2026-01-01', comments: [{ author_name: 'Shop', body: 'Thank you', created_at: '2026-01-02' }],
    }];
    for (const role of [null, 'user', 'admin', 'developer']) {
        const html = await renderReviews(role ? { role } : null, reviews);
        const section = html.slice(html.indexOf('id="reviews"'), html.indexOf('<!-- Quote Form Anchor -->'));
        assert.match(section, /<h2>Reviews<\/h2>/);
        assert.ok(section.indexOf('Great tank') < section.indexOf('Rating breakdown'));
        assert.match(section, /Thank you/);
        assert.equal(section.includes('action="/reviews/9/comments"'), role === 'admin' || role === 'developer');
        if (role === 'admin' || role === 'developer') {
            const form = section.match(/<form action="\/reviews\/9\/comments"[\s\S]*?<\/form>/)[0];
            assert.match(form, /<textarea name="body"/);
            assert.doesNotMatch(form, /name="(?:author_name|email)"/);
        }
        assert.deepEqual(Array.from(section.matchAll(/data-review-rating="(\d)"/g), match => Number(match[1])), [1, 2, 3, 4, 5]);
    }

    const empty = await renderReviews(null, []);
    assert.match(empty, /No reviews yet/);
    assert.equal(Array.from(empty.matchAll(/data-review-rating="/g)).length, 5);
});

test('review comment endpoint rejects guests and customers but accepts admin roles', async t => {
    const originalFind = Review.findById;
    const originalAdd = Review.addComment;
    const saved = [];
    Review.findById = async () => ({ id: 9, product_id: 42, product_slug: 'tank' });
    Review.addComment = async (id, comment) => { saved.push({ id, comment }); };
    t.after(() => {
        Review.findById = originalFind;
        Review.addComment = originalAdd;
    });

    const app = express();
    app.use(express.urlencoded({ extended: false }));
    app.use((req, res, next) => {
        const role = req.get('x-test-role');
        req.user = role ? { role } : null;
        req.isAuthenticated = () => Boolean(req.user);
        req.flash = () => {};
        next();
    });
    app.use('/reviews', reviewsRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const url = `http://127.0.0.1:${server.address().port}/reviews/9/comments`;
    for (const [role, status] of [[null, 401], ['user', 302], ['admin', 302], ['developer', 302]]) {
        const headers = { 'Content-Type': 'application/x-www-form-urlencoded' };
        if (role) headers['x-test-role'] = role;
        const response = await fetch(url, {
            method: 'POST', headers, redirect: 'manual',
            body: new URLSearchParams({ author_name: 'Imposter', email: 'invalid', body: 'Thank you' }),
        });
        assert.equal(response.status, status);
        if (role === 'user') assert.equal(response.headers.get('location'), '/');
        if (role === 'admin' || role === 'developer') assert.equal(response.headers.get('location'), '/products/tank#reviews');
    }
    assert.deepEqual(saved, [
        { id: 9, comment: { errors: [], authorName: 'Store team', email: null, body: 'Thank you' } },
        { id: 9, comment: { errors: [], authorName: 'Store team', email: null, body: 'Thank you' } },
    ]);
});
