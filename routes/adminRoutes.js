// routes/adminRoutes.js
const express = require("express");
const { isAuthenticated, isAdmin } = require("../middlewares/authenticate");
const Product = require("../models/Product");
const User = require("../models/User");
const productController = require('../controllers/productsController');
const contactController = require('../controllers/contactController');
const categoryController = require('../controllers/categoryController');
const settingsController = require('../controllers/settingsController');
const analyticsController = require('../controllers/analyticsController');
const orderController = require('../controllers/orderController');
const paymentController = require('../controllers/paymentController');
const quoteController = require('../controllers/quoteController');
const Order = require('../models/Order');
const router = express.Router();
router.use(isAuthenticated);
router.use(isAdmin);

router.get("/dashboard", async (req, res) => {
      try {
            let totalProducts = await Product.count();
            let totalCustomers = await User.count('customer');
            let totalContacts = await contactController.getTotal();
            let totalOrders = 0;
            try { totalOrders = await Order.count(); } catch (orderError) { totalOrders = 0; }
            res.render("admin/dashboard", { totalProducts, totalCustomers, totalContacts, totalOrders, title: 'Dashboard', viewPage: 'dashboard' });
      } catch (error) {
            console.log(error);
      }
})

// Products
router.get("/products", productController.list);
router.get("/products/new", productController.createForm);
router.post("/products/create", productController.create);
router.get("/products/:id", productController.show);
router.get("/products/:id/edit", productController.editForm);
router.post("/products/:id/update", productController.update);
router.post("/products/:id/delete", productController.delete);

// Contacts
router.get('/contacts', contactController.list);
router.get('/contacts/:id', contactController.show);
router.get('/contacts/:id/reply', contactController.replyForm);
router.post('/contacts/:id/send-reply', contactController.sendReply);
router.post('/contacts/:id/delete', contactController.delete);
router.post('/contacts/:id/mark-read', contactController.markAsRead);
router.post('/contacts/:id/mark-replied', contactController.markAsReplied);

// Quote requests
router.get('/quotes', quoteController.adminList);
router.post('/quotes/:id/contacted', quoteController.markContacted);
router.post('/quotes/:id/delete', quoteController.remove);

// Categories
router.get('/categories', categoryController.list);
router.get('/categories/new', categoryController.createForm);
router.post('/categories/create', categoryController.create);
router.get('/categories/:categoryId', categoryController.show);
router.get('/categories/:categoryId/edit', categoryController.editForm);
router.post('/categories/:categoryId/update', categoryController.update);
router.post('/categories/:categoryId/delete', categoryController.delete);

router.get('/settings', settingsController.getSettingsPage);
router.post('/settings', settingsController.saveSettings);

// Customers
router.get('/customers', async (req, res) => {
      try {
            let customers = await User.getAll('customer');
            res.render("admin/customer/index", { customers, viewPage: 'customers', title: 'Customers' });
      } catch (error) {
            console.log(error);
      }
});

// Customers
router.get('/customers/:id', async (req, res) => {
      try {
            let customer = await User.getById(req.params.id);
            if (!customer) {
                  req.flash('error', 'Customer not found.');
                  return res.redirect('/admin/customers');
            }
            res.render("admin/customer/show", { customer, viewPage: 'customers-show', title: 'Customer Details' });
      } catch (error) {
            console.log(error);
      }
});

router.delete('/customers/:id/delete', async (req, res) => {
      try {
            console.log(req.params.id);
            await User.delete(req.params.id);
            req.flash('success', 'Customer deleted successfully.');
            res.redirect('/admin/customers');
      } catch (error) {
            console.log(error);
      }
});

router.get('/orders', orderController.adminList);
router.get('/orders/:id', orderController.adminShow);
router.post('/orders/:id/status', orderController.adminUpdateStatus);
router.post('/orders/:id/payment', paymentController.recordPayment);

// Invoices & Quotations generator
router.get('/invoices', (req, res) => {
  res.render('admin/invoices/index', { viewPage: 'invoices', title: 'Invoices & Quotations' });
});

// Analytics
router.get("/analytics", analyticsController.getAnalyticsDashboard);
router.get("/analytics/realtime", analyticsController.getRealtimeData);

module.exports = router;