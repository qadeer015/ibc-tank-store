const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ejs = require('ejs');

const view = path.join(__dirname, '../views/public/products/show.ejs');

function renderProduct(stock) {
    return ejs.renderFile(view, {
        product: { id: 42, slug: 'tank-and-co', name: 'Tank & Co', stock, price: 100, rating: 0, rating_count: 0 },
        productImages: [],
        reviews: [],
        relatedProducts: [],
        siteUrl: 'https://ibctankstore.com',
        settings: { contact_number: '923001234567', price_currency: 'PKR' },
    });
}

test('mobile purchase bar submits quantity and links to the product on WhatsApp', async () => {
    const html = await renderProduct(8);
    const form = html.match(/<form[^>]*class="ibc-mobile-purchase-bar"[\s\S]*?<\/form>/)[0];
    assert.match(form, /action="\/cart\/add"/);
    assert.match(form, /name="productId" value="42"/);
    assert.match(form, /name="quantity" value="1" min="1" max="8"/);
    assert.match(form, /type="submit"/);
    assert.match(form, /Tank%20%26%20Co/);
    assert.match(form, /ibctankstore.com%2Fproducts%2Ftank-and-co/);
    assert.doesNotMatch(form, /data-product-quote-open/);

    const unavailable = (await renderProduct(0)).match(/<form[^>]*class="ibc-mobile-purchase-bar"[\s\S]*?<\/form>/)[0];
    assert.match(unavailable, /id="mobile-cart-quantity"[^>]*disabled/);
    assert.match(unavailable, /type="submit"[^>]*disabled/);
    assert.match(unavailable, /data-qty-step="-1"[^>]*disabled/);
    assert.match(unavailable, /data-qty-step="1"[^>]*disabled/);
});

test('product and mobile quantities stay synchronized when typed or stepped', async () => {
    const body = await renderProduct(8);
    const html = await ejs.renderFile(path.join(__dirname, '../views/layouts/public.ejs'), {
        body,
        NODE_ENV: 'test',
        year: 2026,
        settings: { contact_number: '923001234567', contact_email: 'test@example.com' },
    });
    const script = html.match(/<script>\s*document\.body\.classList\.add\('ibc-product-page'\);([\s\S]*?)<\/script>/)[0]
        .replace(/^<script>|<\/script>$/g, '');
    const quantityScript = html.match(/<script src="(\/js\/quantity-controls\.js)"><\/script>/);
    assert.ok(quantityScript, 'public layout must load the quantity controls script');
    assert.ok(html.indexOf(quantityScript[0]) > html.indexOf('id="mobile-cart-quantity"'));
    function quantityControl() {
        const listeners = {};
        const input = {
            value: '1', min: '1', max: '8', disabled: false,
            addEventListener(type, handler) { (listeners[type] ||= []).push(handler); },
            dispatchEvent(event) { (listeners[event.type] || []).forEach(handler => handler()); },
        };
        const buttons = [-1, 1].map(step => ({
            getAttribute() { return String(step); },
            addEventListener(type, handler) { this.click = handler; },
        }));
        return {
            input, buttons,
            querySelector() { return input; },
            querySelectorAll() { return buttons; },
        };
    }
    const product = quantityControl();
    const mobile = quantityControl();
    const quote = quantityControl();
    const document = {
        body: { classList: { add() {} } },
        getElementById(id) { return id === 'cart-quantity' ? product.input : mobile.input; },
        querySelectorAll(selector) { return selector === '[data-quantity-control]' ? [product, mobile, quote] : []; },
    };
    const context = { document, Event: class { constructor(type) { this.type = type; } } };
    vm.runInNewContext(script, context);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public', quantityScript[1]), 'utf8'), context);

    mobile.buttons[1].click();
    assert.equal(product.input.value, '2');
    product.buttons[0].click();
    assert.equal(product.input.value, '1');
    assert.equal(mobile.input.value, '1');
    quote.buttons[1].click();
    assert.equal(quote.input.value, '2');
    assert.equal(product.input.value, '1');
    product.input.value = '7';
    product.input.dispatchEvent({ type: 'input' });
    assert.equal(mobile.input.value, '7');
    product.buttons[1].click();
    mobile.buttons[1].click();
    assert.equal(product.input.value, '8');
    assert.equal(mobile.input.value, '8');
});

test('cart quantity controls retain their own update handler without a duplicate stepper handler', async () => {
    const cart = await ejs.renderFile(path.join(__dirname, '../views/public/cart/index.ejs'), {
        count: 1, currency: 'PKR', subtotal: 100,
        cartItems: [{ id: 1, slug: 'tank', name: 'Tank', quantity: 1, stock: 8, price: 100 }],
    });
    const form = cart.match(/<form[^>]*data-qty-form[^>]*>/)[0];
    assert.doesNotMatch(form, /data-quantity-control/);
    assert.match(cart, /<script src="\/js\/cart\.js"><\/script>/);
});
