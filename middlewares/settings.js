// middleware/settingMiddleware.js
const Setting = require("../models/Setting");
const { readSettingsCookie, saveSettingsCookie } = require("../utils/settingsCookie");

module.exports = async function settingMiddleware(req, res, next) {
    const fallbackSettings = {
        contact_number: '03204904565',
        contact_email: 'info@ibctankstore.com',
        price_currency: 'PKR'
    };

    try {
        let settings = readSettingsCookie(req);

        // If not cached, fetch from DB
        if (!settings) {
            const settingsArray = await Setting.all();
            settings = {};

            settingsArray.forEach((s) => {
                try {
                    settings[s.key] = JSON.parse(s.value);
                } catch {
                    settings[s.key] = s.value;
                }
            });
            // Save to cookie for future requests
            saveSettingsCookie(res, settings);
        }

        // Make settings accessible to views
        res.locals.settings = { ...fallbackSettings, ...(settings || {}) };
        next();
    } catch (err) {
        console.error("Error in setting middleware:", err);
        res.locals.settings = fallbackSettings;
        next();
    }
};