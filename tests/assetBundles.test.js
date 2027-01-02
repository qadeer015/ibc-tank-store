const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const ejs = require('ejs');

const root = path.join(__dirname, '..');
const dist = path.join(root, 'public/assets/dist');

test('production build creates minified, versioned bundles for both layouts', () => {
    execFileSync(process.execPath, ['scripts/build-assets.js'], { cwd: root });
    const files = ['public.bundle.css', 'public.bundle.js', 'admin.bundle.css', 'admin.bundle.js'];
    const hash = crypto.createHash('sha256');
    for (const file of files) {
        const content = fs.readFileSync(path.join(dist, file));
        assert.ok(content.length > 0, `${file} is empty`);
        hash.update(content);
    }
    assert.equal(JSON.parse(fs.readFileSync(path.join(dist, 'manifest.json'))).version, hash.digest('hex').slice(0, 10));

    const publicSources = [
        'bootstrap.min.js', 'header.js', 'cart.js', 'notification.js',
        'quantity-controls.js', 'fancybox.js', 'search-suggest.js',
    ];
    const sourceBytes = publicSources.reduce((sum, file) => sum + fs.statSync(path.join(root, 'public/js', file)).size, 0);
    assert.ok(fs.statSync(path.join(dist, 'public.bundle.js')).size < sourceBytes);

    const adminCss = fs.readFileSync(path.join(dist, 'admin.bundle.css'), 'utf8');
    for (const css of [adminCss, fs.readFileSync(path.join(dist, 'public.bundle.css'), 'utf8')]) {
        assert.match(css, /url\(['"]?data:image\/svg\+xml/);
        assert.doesNotMatch(css, /\/data:/);
    }
    assert.match(adminCss, /:where\(body\.invoice-page\) \.card/);
    const adminJs = fs.readFileSync(path.join(dist, 'admin.bundle.js'), 'utf8');
    assert.doesNotMatch(adminJs, /import\s*\(\s*path\s*\)/);
});

test('layouts load only their own local bundle pair', async () => {
    const common = { user: null, title: 'Test', viewPage: 'dashboard', path: '/admin/dashboard', productImages: [], assetVersion: 'test' };
    const admin = await ejs.renderFile(path.join(root, 'views/layouts/admin.ejs'), { ...common, body: '' });
    const publicHtml = await ejs.renderFile(path.join(root, 'views/layouts/public.ejs'), {
        ...common, body: '', NODE_ENV: 'test', year: 2027,
        settings: { contact_number: '123', contact_email: 'test@example.com' },
    });
    for (const [html, layout] of [[admin, 'admin'], [publicHtml, 'public']]) {
        const scripts = [...html.matchAll(/<script[^>]+src="(\/[^"]+)"/g)].map(match => match[1]);
        const styles = [...html.matchAll(/<link[^>]+href="(\/[^"]+\.css[^"]*)"/g)].map(match => match[1]);
        assert.deepEqual(scripts, [`/assets/dist/${layout}.bundle.js?v=test`]);
        assert.deepEqual(styles, [`/assets/dist/${layout}.bundle.css?v=test`]);
        assert.match(html, new RegExp(`<script defer src="/assets/dist/${layout}\\.bundle\\.js`));
    }
});
