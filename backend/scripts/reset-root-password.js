require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const bcrypt = require('bcryptjs');
const { query } = require('../config/database');

(async () => {
  const email = process.argv[2];
  const newPassword = process.argv[3];

  if (!email || !newPassword) {
    // List admins
    const cols = await query("SHOW COLUMNS FROM users");
    console.log('\n=== USERS TABLE COLUMNS ===');
    console.log(cols.map((c) => c.Field).join(', '));
    const admins = await query(
      "SELECT id, tenant_id, email, name, role, role_id, is_active FROM users ORDER BY id"
    );
    console.log('\n=== ADMIN USERS ===');
    console.table(admins);
    console.log('\nUsage: node scripts/reset-root-password.js <email> <newPassword>\n');
    process.exit(0);
  }

  const hash = await bcrypt.hash(newPassword, 10);
  const result = await query(
    'UPDATE users SET password_hash = ?, require_password_change = 0 WHERE email = ?',
    [hash, email]
  );
  console.log(`Updated rows: ${result.affectedRows}`);
  console.log(`Email: ${email}`);
  console.log(`New password: ${newPassword}`);
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
