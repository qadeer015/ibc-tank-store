// === api/emailService.js ===
const nodemailer =  require("nodemailer");
const Setting = require("../models/Setting");

const  sendEmail =  async function({to, subject, text, html}) {
  try {
    const settings = await Setting.all();
    const contactSetting = settings.find((setting) => setting.key === 'contact_email');
    let contactEmail = contactSetting ? contactSetting.value : null;
    if (contactEmail) {
      try {
        contactEmail = JSON.parse(contactEmail);
      } catch {
        // Plain-text setting values are also supported.
      }
    }

    if (!contactEmail) {
      throw new Error('Contact email is not configured');
    }

    // Create transporter
    const transporter = nodemailer.createTransport({
      host: process.env.BREVO_SMTP_SERVER,
      port: process.env.BREVO_SMTP_PORT,
      secure: false,
      auth: {
        user: process.env.BREVO_SMTP_LOGIN,
        pass: process.env.BREVO_SMTP_KEY
      }
    });

    // Send email
    const info = await transporter.sendMail({
      from: `"IBC Tank Store" <${contactEmail}>`,
      to,
      subject,
      text,
      html
    });

  } catch (err) {
    console.error("Error sending email:", err);
  }
}

module.exports = {
  sendEmail
};
