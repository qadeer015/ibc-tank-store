// routes/sitemapRoutes.js
const express = require('express');
const router = express.Router();
const Product = require('../models/Product');
const Category = require('../models/Category');
const {
  SITE_URL,
  STATIC_PAGES,
  escapeXml,
} = require('../utils/seo');

router.get('/sitemap.xml', async (req, res) => {
  try {
    const [products, categories] = await Promise.all([
      Product.getSitemapEntries(),
      Category.getAll({ activeOnly: true }),
    ]);

    const urls = [
      ...STATIC_PAGES.map((page) => `${SITE_URL}${page.path}`),
      ...categories.map((category) => `${SITE_URL}/categories/${category.slug}`),
      ...products.map((product) => `${SITE_URL}/products/${product.slug}`),
    ];

    const body = urls
      .map(
        (url) => `  <url>
    <loc>${escapeXml(url)}</loc>
  </url>`
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${body}
</urlset>`;

    res.header('Content-Type', 'application/xml; charset=utf-8');
    res.header('Cache-Control', 'public, max-age=3600');
    res.send(xml);
  } catch (error) {
    console.error('Sitemap generation error:', error);
    res.status(500).type('text/plain').send('Sitemap temporarily unavailable');
  }
});

module.exports = router;