const db = require('../config/database');

/**
 * Migration: Adapter la table workflow_rules au format attendu par le controller
 * 
 * Ancienne structure:
 * - context, role, approver_id, threshold, level, is_enabled
 * 
 * Nouvelle structure:
 * - entity_type, condition, approvers (JSON), priority, is_active
 */

(async () => {
  try {
    console.log('🔄 Migration: Adapter workflow_rules\n');
    
    // 1. Sauvegarder les données existantes
    console.log('1️⃣ Sauvegarde des données existantes...');
    const existingRules = await db.query('SELECT * FROM workflow_rules');
    console.log(`   Trouvé ${existingRules.length} règle(s) existante(s)`);
    
    // 2. Renommer l'ancienne table
    console.log('\n2️⃣ Sauvegarde de l\'ancienne table...');
    await db.query('RENAME TABLE workflow_rules TO workflow_rules_old');
    console.log('   ✅ Table renommée en workflow_rules_old');
    
    // 3. Créer la nouvelle table
    console.log('\n3️⃣ Création de la nouvelle table...');
    await db.query(`
      CREATE TABLE workflow_rules (
        id VARCHAR(36) PRIMARY KEY,
        tenant_id VARCHAR(36) NOT NULL,
        entity_type VARCHAR(50) NOT NULL COMMENT 'Type: invoice, purchase_order, expense, etc.',
        \`condition\` JSON NULL COMMENT 'Conditions pour déclencher cette règle',
        approvers JSON NOT NULL COMMENT 'Liste des approbateurs avec leurs seuils',
        priority INT DEFAULT 0 COMMENT 'Ordre de priorité (0 = plus haute)',
        is_active BOOLEAN DEFAULT TRUE,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_tenant (tenant_id),
        INDEX idx_entity_type (entity_type),
        INDEX idx_active (is_active),
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    console.log('   ✅ Nouvelle table créée');
    
    // 4. Migrer les données (si existantes)
    if (existingRules.length > 0) {
      console.log('\n4️⃣ Migration des données existantes...');
      
      // Grouper par tenant_id et context
      const groupedRules = {};
      existingRules.forEach(rule => {
        const key = `${rule.tenant_id}_${rule.context}`;
        if (!groupedRules[key]) {
          groupedRules[key] = {
            tenant_id: rule.tenant_id,
            context: rule.context,
            approvers: []
          };
        }
        groupedRules[key].approvers.push({
          id: rule.id,
          role: rule.role,
          approverId: rule.approver_id,
          threshold: parseFloat(rule.threshold)
        });
      });
      
      // Insérer les règles groupées
      for (const [key, group] of Object.entries(groupedRules)) {
        const newId = require('uuid').v4();
        const entityType = group.context.toLowerCase(); // INVOICE → invoice
        
        await db.query(`
          INSERT INTO workflow_rules 
          (id, tenant_id, entity_type, approvers, priority, is_active)
          VALUES (?, ?, ?, ?, ?, ?)
        `, [
          newId,
          group.tenant_id,
          entityType,
          JSON.stringify(group.approvers),
          0,
          true
        ]);
        
        console.log(`   ✅ Migré ${group.approvers.length} approbateur(s) pour ${entityType}`);
      }
    } else {
      console.log('\n4️⃣ Aucune donnée à migrer');
    }
    
    console.log('\n✅ Migration terminée avec succès!\n');
    console.log('📝 Note: L\'ancienne table "workflow_rules_old" a été conservée.');
    console.log('   Vous pouvez la supprimer après vérification: DROP TABLE workflow_rules_old;\n');
    
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Erreur lors de la migration:', error.message);
    console.error(error.stack);
    console.error('\n⚠️  La table workflow_rules_old a été créée mais la migration a échoué.');
    console.error('   Pour annuler: RENAME TABLE workflow_rules_old TO workflow_rules;\n');
    process.exit(1);
  }
})();
