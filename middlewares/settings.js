// middleware/settingMiddleware.js
const Setting = require("../models/Setting");

const viewSettings = new Set([
    'app_name', 'contact_number', 'contact_email', 'price_currency',
    'notify_after_signin', 'restrict_for_payment', 'due_date_for_payment'
]);

module.exports = async function settingMiddleware(req, res, next) {
    if (req.cookies && Object.hasOwn(req.cookies, 'ibc_tank_store_settings')) {
        res.clearCookie('ibc_tank_store_settings', { path: '/' });
    }

    try {
        const settingsArray = await Setting.all();
        const settings = { price_currency: 'PKR' };
        settingsArray.forEach((s) => {
            if (!viewSettings.has(s.key)) return;
            try {
                settings[s.key] = JSON.parse(s.value);
            } catch {
                settings[s.key] = s.value;
            }
        });
        res.locals.settings = settings;
        next();
    } catch (err) {
        next(err);
    }
};