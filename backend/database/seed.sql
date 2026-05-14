-- Sample data for testing API connectivity
-- Run: mysql -u root -p lumina_erp < backend/database/seed.sql

-- Insert test tenant
INSERT INTO tenants (id, name, slug, email, is_active, subscription_plan) VALUES
('test-tenant-001', 'Test Company', 'testcompany', 'test@company.com', TRUE, 'PRO')
ON DUPLICATE KEY UPDATE name=name;

-- Insert test user
INSERT INTO users (id, tenant_id, email, password_hash, name, role, is_active) VALUES
('user-test-001', 'test-tenant-001', 'john@testcompany.com', '$2a$10$rXVzJ0YhK4YrKx4pRxDYquQb3MxM.xQPYC8v8qC5F3H3Py0FLxpUu', 'John Doe', 'MANAGER', TRUE)
ON DUPLICATE KEY UPDATE name=name;

-- Insert test partner (client)
INSERT INTO partners (id, tenant_id, type, name, email, phone, address, is_active) VALUES
('partner-001', 'test-tenant-001', 'CLIENT', 'Acme Corporation', 'contact@acme.com', '+1-555-0100', '123 Business St, New York', TRUE)
ON DUPLICATE KEY UPDATE name=name;

-- Insert test product
INSERT INTO products (id, tenant_id, name, sku, description, unit_price, cost_price, currency, stock_quantity, is_active) VALUES
('product-001', 'test-tenant-001', 'Professional Service', 'SRV-001', 'Consulting services per hour', 150.00, 50.00, 'USD', 999, TRUE)
ON DUPLICATE KEY UPDATE name=name;

-- Insert test invoice
INSERT INTO invoices (id, tenant_id, reference, type, status, partner_id, partner_name, date, due_date, currency, subtotal, tax_amount, total, notes, created_by) VALUES
('invoice-001', 'test-tenant-001', 'INV-2024-0001', 'INVOICE', 'DRAFT', 'partner-001', 'Acme Corporation', '2024-12-01', '2024-12-31', 'USD', 150.00, 30.00, 180.00, 'Test invoice for API connectivity', 'user-test-001'),
('invoice-002', 'test-tenant-001', 'INV-2024-0002', 'INVOICE', 'VALIDATED', 'partner-001', 'Acme Corporation', '2024-12-05', '2025-01-05', 'USD', 300.00, 60.00, 360.00, 'Second test invoice', 'user-test-001')
ON DUPLICATE KEY UPDATE reference=reference;

-- Insert invoice items
INSERT INTO invoice_items (id, invoice_id, product_id, description, quantity, unit_price, tax_rate, line_total) VALUES
('item-001', 'invoice-001', 'product-001', 'Professional Service', 1.00, 150.00, 20.00, 150.00),
('item-002', 'invoice-002', 'product-001', 'Professional Service', 2.00, 150.00, 20.00, 300.00)
ON DUPLICATE KEY UPDATE description=description;

SELECT '✅ Sample data inserted successfully!' as status;
SELECT CONCAT('📊 Tenants: ', COUNT(*)) as info FROM tenants WHERE id = 'test-tenant-001';
SELECT CONCAT('📊 Invoices: ', COUNT(*)) as info FROM invoices WHERE tenant_id = 'test-tenant-001';
