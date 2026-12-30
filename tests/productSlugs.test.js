const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const express = require('express');
const { productSlug } = require('../utils/productSlug');
const { SITE_URL } = require('../utils/seo');
const db = require('../config/db');
const Product = require('../models/Product');
const Review = require('../models/Review');
const Category = require('../models/Category');
const productRoutes = require('../routes/productRoutes');
const sitemapRoutes = require('../routes/sitemapRoutes');

const mappings = {
    17: 'water-storage-tank',
    18: 'tank-product-id-18',
};

test('new product slugs are lowercase, URL-safe and not numeric-only', () => {
    assert.equal(productSlug('  1000L Chemical & Storage Tank  '), '1000l-chemical-storage-tank');
    assert.equal(productSlug('Crème Tank'), 'creme-tank');
    assert.equal(productSlug('123'), 'product-123');
    assert.equal(productSlug('!!!'), 'product');
    assert.ok(productSlug('tank '.repeat(100)).length <= 200);
});

test('creating a product retries slug collisions but propagates other database errors', async t => {
    const originalExecute = db.execute;
    t.after(() => { db.execute = originalExecute; });
    const attemptedSlugs = [];
    db.execute = async (sql, params) => {
        if (sql.startsWith('INSERT INTO products')) {
            attemptedSlugs.push(params[1]);
            if (attemptedSlugs.length === 1) {
                throw Object.assign(new Error('duplicate slug'), {
                    code: 'ER_DUP_ENTRY', sqlMessage: "Duplicate entry 'tank' for key 'products_slug_unique'",
                });
            }
            return [{ insertId: 42 }];
        }
        return [[{ id: 42, name: 'Tank', slug: 'tank-2' }]];
    };

    const product = await Product.create('Tank', '', 100, [], 1, 'new', 1);
    assert.deepEqual(attemptedSlugs, ['tank', 'tank-2']);
    assert.equal(product.slug, 'tank-2');

    const error = Object.assign(new Error('duplicate name'), {
        code: 'ER_DUP_ENTRY', sqlMessage: "Duplicate entry 'slug tank' for key 'name'",
    });
    db.execute = async () => { throw error; };
    await assert.rejects(Product.create('Tank', '', 100, [], 1, 'new', 1), error);
});

test('legacy product URLs redirect directly to canonical slugs and sitemap uses slugs', async t => {
    const originals = {
        getById: Product.getById,
        getBySlug: Product.getBySlug,
        getRelated: Product.getRelated,
        getSitemapEntries: Product.getSitemapEntries,
        getProductReviews: Review.getProductReviews,
        getAll: Category.getAll,
    };
    const products = Object.entries(mappings).map(([id, slug]) => ({
        id: Number(id), slug, name: 'IBC Tank', price: 100, stock: 5,
        images: [], rating: 0, rating_count: 0,
    }));
    Product.getById = async id => products.find(product => product.id === Number(id)) || null;
    Product.getBySlug = async slug => products.find(product => product.slug.toLowerCase() === slug.toLowerCase()) || null;
    Product.getRelated = async () => [];
    Product.getSitemapEntries = async () => products;
    Review.getProductReviews = async () => [];
    Category.getAll = async options => {
        assert.deepEqual(options, { activeOnly: true });
        return [{ slug: 'category&test', updated_at: '2020-01-01' }];
    };
    t.after(() => {
        Product.getById = originals.getById;
        Product.getBySlug = originals.getBySlug;
        Product.getRelated = originals.getRelated;
        Product.getSitemapEntries = originals.getSitemapEntries;
        Review.getProductReviews = originals.getProductReviews;
        Category.getAll = originals.getAll;
    });

    const app = express();
    app.use((req, res, next) => {
        req.flash = () => {};
        res.locals.settings = { price_currency: 'PKR' };
        res.render = (view, data) => res.json({ view, ...data });
        next();
    });
    app.use('/products', productRoutes);
    app.use(sitemapRoutes);
    const server = app.listen(0, '127.0.0.1');
    await new Promise(resolve => server.once('listening', resolve));
    t.after(() => new Promise(resolve => server.close(resolve)));
    const origin = `http://127.0.0.1:${server.address().port}`;

    for (const [id, slug] of Object.entries(mappings)) {
        const redirect = await fetch(`${origin}/products/${id}?action=write_a_review`, { redirect: 'manual' });
        assert.equal(redirect.status, 301);
        assert.equal(redirect.headers.get('location'), `/products/${slug}?action=write_a_review`);
        const destination = await fetch(`${origin}${redirect.headers.get('location')}`, { redirect: 'manual' });
        assert.equal(destination.status, 200);
        const page = await destination.json();
        assert.equal(page.product.id, Number(id));
        assert.equal(page.canonicalPath, `/products/${slug}`);
        assert.equal(page.path, `/products/${slug}`);
        assert.equal(page.schemaMarkup[0].offers.url, `${SITE_URL}/products/${slug}`);
        assert.equal(page.schemaMarkup[1].itemListElement[2].item, `${SITE_URL}/products/${slug}`);
    }

    const uppercase = await fetch(`${origin}/products/WATER-STORAGE-TANK`, { redirect: 'manual' });
    assert.equal(uppercase.status, 301);
    assert.equal(uppercase.headers.get('location'), '/products/water-storage-tank');

    const sitemap = await (await fetch(`${origin}/sitemap.xml`)).text();
    assert.ok(sitemap.includes(`<loc>${SITE_URL}/</loc>`));
    assert.ok(sitemap.includes(`<loc>${SITE_URL}/categories/category&amp;test</loc>`));
    assert.doesNotMatch(sitemap, /<(lastmod|changefreq|priority)>/);
    for (const [id, slug] of Object.entries(mappings)) {
        assert.ok(sitemap.includes(`<loc>${SITE_URL}/products/${slug}</loc>`));
        assert.ok(!sitemap.includes(`<loc>${SITE_URL}/products/${id}</loc>`));
    }
});

test('migration derives unique slugs from product names', {
    skip: process.env.TEST_PRODUCT_SLUG_MIGRATION !== '1',
}, async () => {
    const connection = await db.getConnection();
    try {
        await connection.query('CREATE TEMPORARY TABLE products (id INT PRIMARY KEY, name VARCHAR(255))');
        const products = [
            [150001, 'Large Blue Tank'],
            [1, 'Same Tank'],
            [2, 'Same Tank'],
            [3, 'Same Tank Product ID 1'],
            [4, '123'],
            [5, '!!!'],
            [6, 'Product'],
            [7, 'A'.repeat(255)],
        ];
        for (const product of products) {
            await connection.query('INSERT INTO products (id, name) VALUES (?, ?)', product);
        }
        const migration = await fs.readFile(path.join(__dirname, '../database_schema/migrations/add_product_slugs.sql'), 'utf8');
        for (const statement of migration.split(';')) {
            if (statement.trim()) await connection.query(statement);
        }
        const [rows] = await connection.query('SELECT id, slug FROM products');
        const slugs = new Map(rows.map(row => [row.id, row.slug]));
        assert.equal(slugs.get(150001), 'large-blue-tank');
        assert.equal(slugs.get(1), 'same-tank-product-id-1');
        assert.equal(slugs.get(2), 'same-tank-product-id-2');
        assert.equal(slugs.get(3), 'same-tank-product-id-1-product-id-3');
        assert.equal(slugs.get(4), 'product-123');
        assert.equal(slugs.get(5), 'product-product-id-5');
        assert.equal(slugs.get(6), 'product-product-id-6');
        assert.equal(slugs.get(7).length, 200);
        assert.equal(new Set(slugs.values()).size, products.length);
    } finally {
        connection.destroy();
    }
});
