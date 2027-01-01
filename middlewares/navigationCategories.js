const Category = require('../models/Category');

const COOKIE_NAME = 'ibc_navigation_categories';
const CACHE_MS = 15 * 60 * 1000;

function validCache(cache, now) {
    return cache && Number.isSafeInteger(cache.expires) &&
        cache.expires > now && cache.expires <= now + CACHE_MS &&
        Array.isArray(cache.categories) && cache.categories.every(category =>
            category && typeof category.name === 'string' && category.name.length <= 255 &&
            typeof category.slug === 'string' && category.slug.length > 0 && category.slug.length <= 255 &&
            typeof category.featured === 'boolean'
        );
}

module.exports = async function navigationCategories(req, res, next) {
    if (!['GET', 'HEAD'].includes(req.method) || req.path.startsWith('/admin') ||
        req.path.startsWith('/api/') || req.path === '/search/suggest' ||
        !req.accepts('html') || res.locals.layout !== 'layouts/public') {
        return next();
    }

    try {
        const now = Date.now();
        let cache = req.signedCookies[COOKIE_NAME];
        if (!validCache(cache, now)) {
            const rows = await Category.getNavigation();
            cache = {
                expires: now + CACHE_MS,
                categories: rows.map(row => ({
                    name: row.name,
                    slug: row.slug,
                    featured: Boolean(row.is_featured),
                })),
            };

            if (Buffer.byteLength(encodeURIComponent(JSON.stringify(cache))) <= 3500) {
                res.cookie(COOKIE_NAME, cache, {
                    signed: true,
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax',
                    maxAge: CACHE_MS,
                    path: '/',
                });
            } else {
                console.warn('Category navigation exceeds cookie size limit; it will be loaded from the database.');
                res.clearCookie(COOKIE_NAME, { path: '/' });
            }
        }

        res.locals.navigationCategories = cache.categories;
        next();
    } catch (error) {
        next(error);
    }
};
