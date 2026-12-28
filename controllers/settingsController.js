// controllers/settingsController.js
const Setting = require("../models/Setting");
const { saveSettingsCookie, clearSettingsCookie } = require("../utils/settingsCookie");

exports.getSettingsPage = async (req, res) => {
  try {
    const settingsArray = await Setting.all();
    const settings = {};

    settingsArray.forEach((s) => {
      try {
        settings[s.key] = JSON.parse(s.value);
      } catch {
        settings[s.key] = s.value;
      }
    });

    res.render("admin/settings", { settings, title: "Settings", viewPage: 'settings' });
  } catch (err) {
    console.error("Error loading settings:", err);
    res.status(500).send("Internal Server Error");
  }
};

exports.saveSettings = async (req, res) => {
  try {
    // Get old settings first
    const oldSettingsArray = await Setting.all();
    const oldSettings = {};
    oldSettingsArray.forEach((s) => {
      try {
        oldSettings[s.key] = JSON.parse(s.value);
      } catch {
        oldSettings[s.key] = s.value;
      }
    });

    const {
      notify_after_signin,
      notify_contact_submission,
      notification_method,
      notification_endpoint,
      contact_number,
      contact_email,
      price_currency,
      tinymce_api_key,
      restrict_for_payment,  
      due_date_for_payment
    } = req.body;

    const allSettings = {
      notify_after_signin: !!notify_after_signin,
      notify_contact_submission: !!notify_contact_submission,
      notification_method,
      notification_endpoint: notification_endpoint|| oldSettings.notification_endpoint,
      contact_number,
      contact_email,
      price_currency: price_currency || oldSettings.price_currency,
      tinymce_api_key: tinymce_api_key || oldSettings.tinymce_api_key,
      restrict_for_payment: !!restrict_for_payment,
      due_date_for_payment: restrict_for_payment ? due_date_for_payment : ''
    };
    
    for (const [key, value] of Object.entries(allSettings)) {
      await Setting.upsert(key, value);
    }

    clearSettingsCookie(res);
    saveSettingsCookie(res, allSettings);

    res.redirect("/admin/settings");
  } catch (err) {
    console.error("Error saving settings:", err);
    res.redirect("/admin/settings");
  }
};
