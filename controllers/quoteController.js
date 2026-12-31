const Contact = require('../models/Contact');

function toWhatsAppNumber(phone) {
    return String(phone || '').replace(/\D/g, '').replace(/^0/, '92');
}

const quoteController = {
    async adminList(req, res) {
        const quotes = (await Contact.getQuotes()).map(quote => ({
            ...quote,
            product: quote.product_type || String(quote.message || '').replace(/^Quote Request - /, ''),
            whatsapp: toWhatsAppNumber(quote.contact_no),
        }));
        res.render('admin/quotes/index', { title: 'Quote Requests', viewPage: 'quotes', quotes });
    },

    async markContacted(req, res) {
        await Contact.updateStatus(req.params.id, 'replied');
        req.flash('success', 'Quote request marked as contacted.');
        res.redirect('/admin/quotes');
    },
    async remove(req, res) {
        await Contact.delete(req.params.id);
        req.flash('success', 'Quote request deleted successfully.');
        res.redirect('/admin/quotes');
    },
};

module.exports = quoteController;
