const db = require('../config/database');

async function createApiKeysTable() {
  console.log('\n🔑 CRÉATION TABLE API_CREDENTIALS\n');
  console.log('═'.repeat(70));

  try {
    // Vérifier si la table existe déjà
    const exists = await db.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE() 
      AND table_name = 'api_credentials'
    `);

    if (exists[0].count > 0) {
      console.log('⚠️  Table api_credentials existe déjà\n');
      
      // Afficher la structure
      const structure = await db.query('DESCRIBE api_credentials');
      console.log('📋 Structure actuelle:\n');
      console.table(structure);
      return;
    }

    // Créer la table
    await db.query(`
      CREATE TABLE api_credentials (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        service_id VARCHAR(50) NOT NULL,
        name VARCHAR(255) NOT NULL,
        config_data JSON NOT NULL,
        status ENUM('CONNECTED', 'ERROR', 'PENDING') DEFAULT 'PENDING',
        last_checked DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_tenant (tenant_id),
        INDEX idx_service (service_id),
        INDEX idx_tenant_service (tenant_id, service_id),
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    console.log('✅ Table api_credentials créée avec succès\n');

    // Afficher la structure
    const structure = await db.query('DESCRIBE api_credentials');
    console.log('📋 Structure de la table:\n');
    console.table(structure);

    console.log('\n📊 Colonnes:');
    console.log('   • id              : Identifiant unique');
    console.log('   • tenant_id       : Isolation multi-tenant');
    console.log('   • service_id      : Type de service (dgi_rdc, openai, stripe, etc.)');
    console.log('   • name            : Nom donné par l\'utilisateur');
    console.log('   • config_data     : Configuration JSON (clés API, tokens, etc.)');
    console.log('   • status          : État de connexion');
    console.log('   • last_checked    : Dernière vérification');
    console.log('   • created_at      : Date de création');
    console.log('   • updated_at      : Date de modification');

    console.log('\n═'.repeat(70));
    console.log('✅ Migration terminée\n');

  } catch (error) {
    console.error('❌ Erreur:', error.message);
    if (error.sql) {
      console.error('   SQL:', error.sql);
    }
  } finally {
    process.exit(0);
  }
}

createApiKeysTable();
