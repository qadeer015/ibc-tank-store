const fs = require('fs/promises');
const path = require('path');
const crypto = require('crypto');
const esbuild = require('esbuild');

const publicDir = path.resolve(__dirname, '../public');
const outDir = path.join(publicDir, 'assets/dist');

const layouts = {
    public: {
        css: ['css/ibc-main.css', 'css/bootstrap.min.css', 'css/styles.css'],
        js: [
            'js/bootstrap.min.js', 'js/header.js', 'js/cart.js', 'js/notification.js',
            'js/quantity-controls.js', 'js/fancybox.js', 'js/search-suggest.js',
        ],
    },
    admin: {
        css: [
            'admin/vendors/bootstrap/css/bootstrap.min.css',
            'admin/assets/css/style.css', 'admin/assets/css/upload.css',
            'css/ibc-main.css', 'admin/vendors/datatables/dataTables.css',
            'admin/assets/css/icon-picker.css',
        ],
        js: [
            'admin/vendors/bootstrap/js/bootstrap.bundle.min.js',
            'admin/vendors/chart.js/chart.umd.js', 'admin/vendors/echarts/echarts.min.js',
            'admin/vendors/jQuery/jquery-3.7.1.min.js', 'admin/vendors/datatables/dataTables.js',
            'admin/vendors/php-email-form/validate.js', 'admin/assets/js/main.js',
            'js/notification.js', 'admin/assets/js/icon-picker.js',
            'admin/assets/js/tinymce.js', 'admin/invoices-and-quotations/script.js',
        ],
    },
};

async function buildLayout(name, { css, js }) {
    const imports = css.map(file => `@import "./${file}";`).join('\n');
    const invoiceCss = name === 'admin'
        ? `\n:where(body.invoice-page) {\n${await fs.readFile(path.join(publicDir, 'admin/invoices-and-quotations/style.css'), 'utf8')}\n}`
        : '';
    await esbuild.build({
        stdin: { contents: imports + invoiceCss, resolveDir: publicDir, loader: 'css' },
        bundle: true,
        minify: true,
        target: ['chrome90', 'firefox90', 'safari14'],
        outfile: path.join(outDir, `${name}.bundle.css`),
        plugins: [{
            name: 'preserve-public-urls',
            setup(build) {
                build.onResolve({ filter: /.*/ }, args => {
                    if (args.kind !== 'url-token') return;
                    // data:, http:, root-relative and #fragment URLs must stay exactly as written.
                    if (/^([a-z][a-z\d+.-]*:|\/|#)/i.test(args.path)) return { path: args.path, external: true };
                    const absolute = path.resolve(args.resolveDir, args.path);
                    return { path: '/' + path.relative(publicDir, absolute).split(path.sep).join('/'), external: true };
                });
            },
        }],
    });

    // Classic scripts need their browser globals and execution order preserved.
    const scripts = await Promise.all(js.map(async file => {
        const source = await fs.readFile(path.join(publicDir, file), 'utf8');
        return (await esbuild.transform(source, {
            loader: 'js', minify: true, target: 'es2020', sourcefile: file,
            legalComments: 'inline',
        })).code;
    }));
    if (name === 'admin') {
        const controllers = await esbuild.build({
            entryPoints: [path.join(publicDir, 'javascript/controllers/index.mjs')],
            bundle: true, minify: true, format: 'iife', target: 'es2020', write: false,
        });
        scripts.push(controllers.outputFiles[0].text);
    }
    await fs.writeFile(path.join(outDir, `${name}.bundle.js`), scripts.join('\n;\n'));
}

async function main() {
    await fs.mkdir(outDir, { recursive: true });
    await Promise.all(Object.entries(layouts).map(([name, files]) => buildLayout(name, files)));
    const hash = crypto.createHash('sha256');
    for (const name of ['public.bundle.css', 'public.bundle.js', 'admin.bundle.css', 'admin.bundle.js']) {
        hash.update(await fs.readFile(path.join(outDir, name)));
    }
    await fs.writeFile(path.join(outDir, 'manifest.json'), JSON.stringify({ version: hash.digest('hex').slice(0, 10) }));
}

main().catch(error => {
    console.error('Failed to build frontend assets:', error);
    process.exitCode = 1;
});
