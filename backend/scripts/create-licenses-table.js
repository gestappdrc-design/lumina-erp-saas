const mysql = require('mysql2/promise');

async function createLicensesTable() {
  const connection = await mysql.createConnection({
    host: 'localhost',
    user: 'gestapp',
    password: 'Securite2025',
    database: 'lumina_erp'
  });

  console.log('📋 Création de la table licenses...\n');

  try {
    // Create licenses table
    await connection.execute(`
      CREATE TABLE IF NOT EXISTS licenses (
        id VARCHAR(36) PRIMARY KEY,
        license_key VARCHAR(255) UNIQUE NOT NULL,
        tier ENUM('TRIAL','BASIC','PRO','ENTERPRISE') NOT NULL,
        duration_months INT NOT NULL,
        status ENUM('AVAILABLE','ASSIGNED','EXPIRED','REVOKED') DEFAULT 'AVAILABLE',
        tenant_id VARCHAR(36),
        assigned_at DATETIME,
        expires_at DATETIME,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE SET NULL,
        INDEX idx_status (status),
        INDEX idx_tenant (tenant_id),
        INDEX idx_license_key (license_key)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    
    console.log('✅ Table licenses créée avec succès!\n');

    // Show table structure
    const [columns] = await connection.execute('DESCRIBE licenses');
    console.log('📊 Structure de la table licenses:\n');
    columns.forEach(col => {
      console.log(`${col.Field.padEnd(20)} | ${col.Type.padEnd(40)} | ${col.Null.padEnd(3)} | ${col.Key.padEnd(3)} | ${col.Default || 'null'}`);
    });

  } catch (error) {
    console.error('❌ Erreur:', error.message);
  } finally {
    await connection.end();
  }
}

createLicensesTable().catch(console.error);
