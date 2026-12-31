// routes/quoteRoutes.js
const express = require('express');
const validator = require('validator');
const router = express.Router();
const Contact = require('../models/Contact');
const { sendEmail } = require('../api/emailService');
const renderTemplate = require('../utils/templateRenderer');
const Setting = require('../models/Setting');

// Submit a quote request (from homepage form and product pages)
router.post('/submit', async (req, res) => {
    try {
        const text = (value, maxLength) =>
            (typeof value === 'string' ? value.trim().slice(0, maxLength) : '') || null;
        const name = text(req.body.name, 255);
        const phone = text(req.body.phone, 20);
        const city = text(req.body.city, 100);
        const product_type = text(req.body.product_type, 255);
        const intended_usage = text(req.body.intended_usage, 255);
        const parsedQuantity = Number(req.body.quantity);
        // Upper bound is the largest value the INT column can hold
        const quantity = Number.isInteger(parsedQuantity) && parsedQuantity > 0 && parsedQuantity <= 2147483647
            ? parsedQuantity : null;

        if (!name || !phone) {
            req.flash('error', 'Name and phone number are required.');
            return res.redirect(req.get('Referer') || '/');
        }

        await Contact.createQuote({ name, contact_no: phone, city, product_type, quantity, intended_usage });

        // Notify admin
        const settingsArr = await Setting.all();
        const settings = {};
        settingsArr.forEach(s => {
            try { settings[s.key] = JSON.parse(s.value); }
            catch { settings[s.key] = s.value; }
        });

        if (settings.notify_contact_submission) {
            const html = renderTemplate('contact_message.html', {
                name: validator.escape(name),
                email: 'N/A',
                contact_no: validator.escape(phone),
                city: validator.escape(city || 'N/A'),
                subject: 'Quote Request',
                message: validator.escape(`Product: ${product_type || 'N/A'}\nQuantity: ${quantity || 'N/A'}\nUsage: ${intended_usage || 'N/A'}`),
                year: new Date().getFullYear()
            });

            sendEmail({
                to: settings.contact_email,
                subject: `New Quote Request from ${name}`,
                text: `Quote from ${name} - ${phone}`,
                html
            });
        }

        req.flash('success', 'Your quote request has been submitted! We will contact you shortly.');
        res.redirect(req.get('Referer') || '/');
    } catch (error) {
        console.error('Quote submit error:', error);
        req.flash('error', 'Failed to submit quote request. Please try again.');
        res.redirect(req.get('Referer') || '/');
    }
});

// Submit a general contact form (from contact page)
router.post('/contact', async (req, res) => {
    try {
        const { name, phone, email, city, subject, message } = req.body;

        if (!name || !message) {
            req.flash('error', 'Name and message are required.');
            return res.redirect(req.get('Referer') || '/');
        }

        await Contact.create(name, email || null, message, phone || null, city || null, subject || null);

        const settingsArr = await Setting.all();
        const settings = {};
        settingsArr.forEach(s => {
            try { settings[s.key] = JSON.parse(s.value); }
            catch { settings[s.key] = s.value; }
        });

        if (settings.notify_contact_submission) {
            const html = renderTemplate('contact_message.html', {
                name,
                email: email || 'N/A',
                contact_no: phone || 'N/A',
                message: `Subject: ${subject || 'N/A'}\n\n${message}`,
                year: new Date().getFullYear()
            });

            sendEmail({
                to: settings.contact_email,
                subject: `New Contact Message from ${name}`,
                text: `Message from ${name} - ${phone || 'No phone'}`,
                html
            });
        }

        req.flash('success', 'Your message has been sent! We will get back to you shortly.');
        res.redirect(req.get('Referer') || '/');
    } catch (error) {
        console.error('Contact submit error:', error);
        req.flash('error', 'Failed to send message. Please try again.');
        res.redirect(req.get('Referer') || '/');
    }
});

module.exports = router;