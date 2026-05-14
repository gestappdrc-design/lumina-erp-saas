require('dotenv').config();
const { query } = require('../config/database');

async function seed() {
  try {
    console.log('🌱 Seeding database...');
    
    // Insert test tenant
    await query(`
      INSERT INTO tenants (id, name, slug, email, is_active, subscription_plan) VALUES
      ('test-tenant-001', 'Test Company', 'testcompany', 'test@company.com', TRUE, 'PRO')
      ON DUPLICATE KEY UPDATE name=name
    `);
    console.log('✅ Test tenant inserted');

    // Insert test user
    await query(`
      INSERT INTO users (id, tenant_id, email, password_hash, name, role, is_active) VALUES
      ('user-test-001', 'test-tenant-001', 'john@testcompany.com', '$2a$10$rXVzJ0YhK4YrKx4pRxDYquQb3MxM.xQPYC8v8qC5F3H3Py0FLxpUu', 'John Doe', 'MANAGER', TRUE)
      ON DUPLICATE KEY UPDATE name=name
    `);
    console.log('✅ Test user inserted');

    // Insert test partner
    await query(`
      INSERT INTO partners (id, tenant_id, type, name, email, phone, address, is_active) VALUES
      ('partner-001', 'test-tenant-001', 'CLIENT', 'Acme Corporation', 'contact@acme.com', '+1-555-0100', '123 Business St, New York', TRUE)
      ON DUPLICATE KEY UPDATE name=name
    `);
    console.log('✅ Test partner inserted');

    // Insert test product
    await query(`
      INSERT INTO products (id, tenant_id, name, sku, description, unit_price, cost_price, currency, stock_quantity, is_active) VALUES
      ('product-001', 'test-tenant-001', 'Professional Service', 'SRV-001', 'Consulting services per hour', 150.00, 50.00, 'USD', 999, TRUE)
      ON DUPLICATE KEY UPDATE name=name
    `);
    console.log('✅ Test product inserted');

    // Insert test invoices
    await query(`
      INSERT INTO invoices (id, tenant_id, reference, type, status, partner_id, partner_name, date, due_date, currency, subtotal, tax_amount, total, notes, created_by) VALUES
      ('invoice-001', 'test-tenant-001', 'INV-2024-0001', 'INVOICE', 'DRAFT', 'partner-001', 'Acme Corporation', '2024-12-01', '2024-12-31', 'USD', 150.00, 30.00, 180.00, 'Test invoice for API connectivity', 'user-test-001'),
      ('invoice-002', 'test-tenant-001', 'INV-2024-0002', 'INVOICE', 'VALIDATED', 'partner-001', 'Acme Corporation', '2024-12-05', '2025-01-05', 'USD', 300.00, 60.00, 360.00, 'Second test invoice', 'user-test-001')
      ON DUPLICATE KEY UPDATE reference=reference
    `);
    console.log('✅ Test invoices inserted');

    // Insert invoice items
    await query(`
      INSERT INTO invoice_items (id, invoice_id, product_id, description, quantity, unit_price, tax_rate, line_total) VALUES
      ('item-001', 'invoice-001', 'product-001', 'Professional Service', 1.00, 150.00, 20.00, 150.00),
      ('item-002', 'invoice-002', 'product-001', 'Professional Service', 2.00, 150.00, 20.00, 300.00)
      ON DUPLICATE KEY UPDATE description=description
    `);
    console.log('✅ Invoice items inserted');

    // Verify
    const tenants = await query("SELECT COUNT(*) as count FROM tenants WHERE id = 'test-tenant-001'");
    const invoices = await query("SELECT COUNT(*) as count FROM invoices WHERE tenant_id = 'test-tenant-001'");
    
    console.log('\n📊 Database seeded successfully!');
    console.log(`   Tenants: ${tenants[0].count}`);
    console.log(`   Invoices: ${invoices[0].count}`);
    
    process.exit(0);
  } catch (error) {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  }
}

seed();
