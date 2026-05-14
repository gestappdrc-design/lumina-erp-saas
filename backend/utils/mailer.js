const nodemailer = require('nodemailer');

let cachedTransporter = null;

function getTransporter() {
  if (cachedTransporter) return cachedTransporter;

  const host = process.env.SMTP_HOST;
  const port = parseInt(process.env.SMTP_PORT || '587', 10);
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASSWORD;

  // Detect placeholder / unconfigured SMTP
  const isConfigured =
    host &&
    user &&
    pass &&
    !user.includes('your_email') &&
    !pass.includes('your_app_password');

  if (!isConfigured) {
    console.warn('⚠️  [mailer] SMTP not configured — falling back to console logging');
    cachedTransporter = {
      sendMail: async (opts) => {
        console.log('📧 [mailer:dev] ======================================');
        console.log(`📧 [mailer:dev] To: ${opts.to}`);
        console.log(`📧 [mailer:dev] Subject: ${opts.subject}`);
        console.log(`📧 [mailer:dev] Text:\n${opts.text || opts.html}`);
        console.log('📧 [mailer:dev] ======================================');
        return { messageId: 'dev-' + Date.now() };
      },
      _dev: true
    };
    return cachedTransporter;
  }

  cachedTransporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass }
  });
  return cachedTransporter;
}

async function sendMail({ to, subject, text, html }) {
  const transporter = getTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'no-reply@lumina-erp.local';
  return transporter.sendMail({ from, to, subject, text, html });
}

module.exports = { sendMail, getTransporter };
