// server.js
const express = require('express');
const app = express();
const cookieParser = require('cookie-parser');
const bodyParser = require('body-parser');
const methodOverride = require("method-override");
const path = require('path');
const morgan = require("morgan");
const passport = require('passport');
const flash = require('connect-flash');
const expressLayouts = require("express-ejs-layouts");
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const pool = require('./db'); // MySQL connection pool
const Product = require('../models/Product');
const Category = require('../models/Category');
const { highlightText, optionalNumber } = require('../utils/search');
const settingMiddleware = require("../middlewares/settings");
const sessionCart = require("../middlewares/sessionCart");

// Routes
const productRoutes = require('../routes/productRoutes');
const categoryRoutes = require('../routes/categoryRoutes');
const contactRoutes = require('../routes/contactRoutes');
const pageRoutes = require('../routes/pageRoutes');
const uploadRoutes = require('../routes/upload.route');
const authRoutes = require("../routes/authRoutes");
const adminRoutes = require("../routes/adminRoutes");
const reviewRoutes = require("../routes/reviewsRoutes");
const aiRoutes = require("../routes/aiRoutes");
const quoteRoutes = require("../routes/quoteRoutes");
const sitemapRoutes = require('../routes/sitemapRoutes');
const cartRoutes = require('../routes/cartRoutes');
const orderRoutes = require('../routes/orderRoutes');
const buyNowRoutes = require('../routes/buyNowRoutes');

require('dotenv').config({
    quiet: true
});

require('./passport');

app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev', {
    skip: function (req, res) {
        return res.statusCode < 400;
    }
}));
app.use(methodOverride("_method"));

// View engine setup
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, '../views'));
app.use(expressLayouts);

app.set("layout", "layouts/public");
app.locals.assetVersion = require('../utils/assetVersion')(path.join(__dirname, '../public'));

// Dynamic sitemap before static files (replaces stale public/sitemap.xml)
app.use(sitemapRoutes);

app.use((req, res, next) => {
    if (!req.path.startsWith('/admin')) {
        res.setHeader('X-Robots-Tag', 'index, follow');
    }
    res.setHeader('Link', '<https://ibctankstore.com/sitemap.xml>; rel="sitemap"');
    next();
});

app.use(express.static(path.join(__dirname, '../public'), {
    maxAge: process.env.NODE_ENV === 'production' ? '1d' : 0
}));
// Serve static files from uploads directory in development
if (process.env.NODE_ENV !== 'production') {
    app.use('/uploads', express.static(path.join(__dirname, '../uploads')));
}

// Middleware
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cookieParser());

// server.js
const sessionStore = new MySQLStore({
    expiration: 86400000, // 1 day in milliseconds
    createDatabaseTable: true, // Will create sessions table if it doesn't exist
    schema: {
        tableName: 'sessions',
        columnNames: {
            session_id: 'session_id',
            expires: 'expires',
            data: 'data'
        }
    }
}, pool);

app.set('trust proxy', 1);

app.use(session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: sessionStore,
    cookie: {
        secure: process.env.NODE_ENV === 'production' ? true : false,
        httpOnly: true,
        sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
        maxAge: 24 * 60 * 60 * 1000
    }
}));

// Passport and flash middleware
app.use(passport.initialize());
app.use(passport.session());
app.use(flash());
app.use(settingMiddleware);
app.use(sessionCart);

app.use((req, res, next) => {
    res.locals.NODE_ENV = process.env.NODE_ENV || 'development';
    res.locals.user = req.user || null;
    res.locals.success = req.flash('success');
    res.locals.error = req.flash('error');
    res.locals.path = req.originalUrl;
    res.locals.title = "IBC Tank Store";
    res.locals.productImages = [];
    res.locals.featuredProducts = [];
    res.locals.minPrice = 0;
    res.locals.maxPrice = 0;
    res.locals.condition = '';
    res.locals.latestProducts = '';
    res.locals.searchQuery = '';
    res.locals.year = new Date().getFullYear();

    // Set layout
    if (res.locals.user?.role !== 'developer' && res.locals.settings.restrict_for_payment) {
        res.locals.layout = "layouts/dev_payment";
    } else if (req.path.startsWith("/admin")) {
        res.locals.layout = "layouts/admin";
    } else {
        res.locals.layout = "layouts/public";
    }
    next();
});

app.get('/', async (req, res, next) => {
    try {
        const [featuredResult, categoriesResult, latestResult] = await Promise.allSettled([
            Product.getTopRated(4, 5),
            Category.getAll({ activeOnly: true }),
            Product.getLatest(8)
        ]);

        if (featuredResult.status === 'rejected') {
            console.error('Featured products unavailable:', featuredResult.reason);
        }
        if (categoriesResult.status === 'rejected') {
            console.error('Categories unavailable:', categoriesResult.reason);
        }
        if (latestResult.status === 'rejected') {
            console.error('Latest products unavailable:', latestResult.reason);
        }

        let featuredProducts = featuredResult.status === 'fulfilled' ? featuredResult.value : [];
        let categories = categoriesResult.status === 'fulfilled' ? categoriesResult.value : [];
        let latestProducts = latestResult.status === 'fulfilled' ? latestResult.value : [];

        const searchQuery = req.query.search || '';
        const selectedCategory = req.query.category || '';
        const minPrice = parseFloat(req.query.minPrice) || 0;
        const maxPrice = parseFloat(req.query.maxPrice) || 1000;
        const condition = req.query.condition || '';

        latestProducts = latestProducts.map(product => ({
            ...product,
            rating: parseFloat(product.rating).toFixed(1),
            price: parseInt(product.price)
        }));

        featuredProducts = featuredProducts.map(product => ({
            ...product,
            rating: parseFloat(product.rating).toFixed(1),
            price: parseInt(product.price)
        }));

        featuredProducts = featuredProducts.map(product => ({
            ...product,
            rating: parseFloat(product.rating).toFixed(1),
            price: parseFloat(product.price).toFixed(2)
        }));


        // NOTE: the settings cookie is already saved by middlewares/settings.js
        // (which runs before this handler). An earlier copy of this block passed
        // the raw Setting.all() array to jwt.sign() and logged an error on every
        // uncached home page hit — removed.

        res.render('public/home', {
            title: 'Home',
            featuredProducts,
            latestProducts,
            categories,
            searchQuery,
            selectedCategory,
            minPrice,
            maxPrice,
            condition,
            productImages: [],
            user: req.user,
            metaTitle: "IBC Tank Store - IBC Tanks & Storage Solutions in Pakistan",
            metaDescription: "Pakistan's trusted supplier of 1000 Liter IBC Tanks. Water, chemical, fertilizer & industrial storage tanks with nationwide delivery. Get a free quote today!",
            metaKeywords: "IBC Tank Pakistan, IBC Tank Lahore, 1000 Liter Water Tank, IBC Tank Price Pakistan, Chemical Storage Tank, Food Grade IBC Tank, Fertilizer IBC Tank",
            canonicalPath: '/',
            path: '/',
            schemaMarkup: null
        });
    } catch (error) {
        console.error('Homepage error:', error);
        // Render the error page instead of redirecting: bouncing between '/'
        // and '/products' could loop forever when both pages failed.
        next(error);
    }
});

app.get('/search/suggest', async (req, res) => {
    try {
        const q = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, 80) : '';
        const suggestions = await Product.suggest(q, 6);
        res.json({
            suggestions: suggestions.map((item) => ({
                id: item.id,
                name: item.name,
                category: item.category_name,
                price: item.price,
            })),
        });
    } catch (error) {
        console.error('Search suggest error:', error);
        res.status(500).json({ suggestions: [] });
    }
});

// Search endpoint
app.get('/search', async (req, res) => {
    try {
        const { q, category, minPrice, maxPrice, condition } = req.query;
        const searchQuery = typeof q === 'string' ? q.trim().slice(0, 80) : '';
        let products = await Product.search({
            query: searchQuery,
            categoryId: category,
            minPrice: optionalNumber(minPrice),
            maxPrice: optionalNumber(maxPrice),
            condition
        });

        products = products.map(product => ({
            ...product,
            rating: parseFloat(product.rating).toFixed(1),
            price: parseInt(product.price, 10) || 0,
            highlightedName: highlightText(product.name, searchQuery),
        }));

        const categories = await Category.getAll();
        res.render('public/search', {
            title: searchQuery ? `Search: ${searchQuery}` : 'Search Results',
            products,
            categories,
            searchQuery,
            selectedCategory: category,
            minPrice,
            maxPrice,
            condition,
            productImages: [],
            user: req.user,
            metaDescription: searchQuery
                ? `Search results for "${searchQuery}" at IBC Tank Store — new and used IBC tanks and storage solutions in Pakistan.`
                : 'Search IBC Tank Store for new and used IBC tanks, drums, and storage solutions in Pakistan.',
        });
    } catch (error) {
        console.error('Search error:', error);
        req.flash('error', 'Search failed');
        res.redirect('/');
    }
});

// Routes
app.use('/', pageRoutes);
app.use('/products', productRoutes);
app.use('/cart', cartRoutes);
app.use('/checkout', orderRoutes);
app.use('/buy-now', buyNowRoutes);
app.use('/categories', categoryRoutes);
app.use('/contact', contactRoutes);
app.use("/auth", authRoutes);
app.use("/reviews", reviewRoutes);
app.use("/uploads", uploadRoutes);
app.use("/admin", adminRoutes);
app.use("/api/ai", aiRoutes);
app.use("/quote", quoteRoutes);

// ========== ADD 404 HANDLER HERE ==========
app.use((req, res) => {
    res.status(404).render('404', {
        title: 'Page Not Found',
        viewPage: "404",
        user: req.user || null
    });
});
// ==========================================

// Error handling middleware (keep this after 404 handler)
// IMPORTANT: never redirect from here. The previous version did
// res.redirect('/'), which produced an infinite redirect loop
// (ERR_TOO_MANY_REDIRECTS) whenever the '/' route itself failed.
app.use((err, req, res, next) => {
    console.error(err.stack || err);
    if (res.headersSent) {
        return next(err);
    }

    res.status(500).render('error', {
        title: 'Server Error',
        // Don't leak stack traces / internals in production
        error: process.env.NODE_ENV === 'production'
            ? { message: 'Something went wrong. Please try again later.' }
            : err,
        user: req.user || null
    });
});

module.exports = app;
