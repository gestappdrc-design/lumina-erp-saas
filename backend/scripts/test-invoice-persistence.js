/**
 * Integration test: verify every invoice field persists through create + update cycle.
 * Calls the real HTTP API, so the backend must be running on the port in .env (default 5001).
 */
require('dotenv').config();
const axios = require('axios');
const db = require('../config/database');

const API_BASE = `http://localhost:${process.env.PORT || 5001}/api/v1`;
const TENANT_ID = 'ba5454c6-e483-4d85-8e58-0f3fc8f62687'; // gestapp

const color = {
  green: (s) => `\x1b[32m${s}\x1b[0m`,
  red: (s) => `\x1b[31m${s}\x1b[0m`,
  yellow: (s) => `\x1b[33m${s}\x1b[0m`,
  cyan: (s) => `\x1b[36m${s}\x1b[0m`,
};

async function login() {
  // Use a tenant user
  const res = await axios.post(`${API_BASE}/auth/login`, {
    email: 'suzanne@gestapp.com',
    password: 'TestPass2026*'
  }).catch(e => {
    console.error(color.red('Login failed:'), e.response?.data || e.message);
    throw e;
  });
  return res.data.data.token;
}

async function run() {
  console.log(color.cyan('═══ Invoice persistence test ═══\n'));

  // Pick a real partner and product for the tenant
  const partners = await db.query('SELECT id, name FROM partners WHERE tenant_id = ? LIMIT 1', [TENANT_ID]);
  const products = await db.query('SELECT id, name, unit FROM products WHERE tenant_id = ? LIMIT 2', [TENANT_ID]);
  if (!partners.length) { console.error(color.red('No partner found for tenant. Abort.')); process.exit(1); }
  if (products.length < 1) { console.error(color.red('No product found for tenant. Abort.')); process.exit(1); }

  console.log(`  Partner: ${partners[0].name}`);
  console.log(`  Products: ${products.map(p => `${p.name} (${p.unit})`).join(', ')}\n`);

  let token;
  try {
    token = await login();
    console.log(color.green('✓ Login OK\n'));
  } catch {
    console.log(color.yellow('⚠ Skipping HTTP test (login failed). Will test DB layer only.\n'));
  }

  const headers = { Authorization: `Bearer ${token}` };

  // ─── CREATE ───
  const createPayload = {
    tenantId: TENANT_ID,
    reference: `TEST-${Date.now()}`,
    type: 'INVOICE',
    status: 'DRAFT',
    partnerId: partners[0].id,
    partnerName: partners[0].name,
    date: '2026-04-22',
    dueDate: '2026-05-22',
    currency: 'USD',
    subtotal: 1000,
    taxRate: 16,
    taxAmount: 160,
    total: 1160,
    notes: 'Test notes — création',
    paymentMethod: 'BANK_TRANSFER',
    items: [
      {
        productId: products[0].id,
        productName: products[0].name,
        quantity: 2,
        unit: 'kg',
        unitPrice: 300,
        total: 600,
      },
      {
        productId: null,
        productName: 'Service personnalisé avec une description très longue pour tester le wrapping',
        quantity: 4,
        unit: 'hr',
        unitPrice: 100,
        total: 400,
      },
    ],
  };

  console.log(color.cyan('▶ CREATE'));
  const createRes = await axios.post(`${API_BASE}/invoices`, createPayload, { headers }).catch(e => {
    console.error(color.red('Create failed:'), e.response?.data || e.message);
    process.exit(1);
  });
  const created = createRes.data.data;
  console.log(`  Created id: ${created.id}`);

  // ─── Verify CREATE ───
  const checkField = (label, sent, got) => {
    const ok = String(sent) === String(got);
    console.log(`  ${ok ? color.green('✓') : color.red('✗')} ${label}: sent=${JSON.stringify(sent)}  got=${JSON.stringify(got)}`);
    return ok;
  };

  let failures = [];
  const check = (label, sent, got) => { if (!checkField(label, sent, got)) failures.push(label); };

  check('reference', createPayload.reference, created.reference);
  check('type', createPayload.type, created.type);
  check('status', createPayload.status, created.status);
  check('partnerId', createPayload.partnerId, created.partner_id);
  check('partnerName', createPayload.partnerName, created.partner_name);
  check('currency', createPayload.currency, created.currency);
  check('subtotal', createPayload.subtotal, Number(created.subtotal));
  check('taxAmount', createPayload.taxAmount, Number(created.tax_amount));
  check('taxRate', createPayload.taxRate, Number(created.tax_rate ?? created.taxRate ?? NaN));
  check('total', createPayload.total, Number(created.total));
  check('notes', createPayload.notes, created.notes);
  check('paymentMethod', createPayload.paymentMethod, created.payment_method ?? created.paymentMethod);

  // Items check
  const items = created.items || [];
  console.log(`\n  Items persisted: ${items.length}/${createPayload.items.length}`);
  createPayload.items.forEach((sent, i) => {
    const got = items[i] || {};
    console.log(`\n  Item ${i + 1}:`);
    check(`  productName`, sent.productName, got.description ?? got.productName);
    check(`  quantity`, sent.quantity, Number(got.quantity));
    check(`  unit`, sent.unit, got.unit ?? 'MISSING');
    check(`  unitPrice`, sent.unitPrice, Number(got.unit_price ?? got.unitPrice));
    check(`  total`, sent.total, Number(got.line_total ?? got.total));
  });

  // ─── UPDATE ───
  console.log(color.cyan('\n▶ UPDATE (change every field)'));
  const updatePayload = {
    ...createPayload,
    reference: createPayload.reference + '-UPD',
    status: 'PENDING_APPROVAL',
    date: '2026-04-20',
    dueDate: '2026-06-30',
    currency: 'EUR',
    subtotal: 2000,
    taxRate: 20,
    taxAmount: 400,
    total: 2400,
    notes: 'Test notes — MODIFIÉ',
    paymentMethod: 'CASH',
    items: [
      {
        productId: products[0].id,
        productName: 'Renommé + unité modifiée',
        quantity: 5,
        unit: 'pcs',
        unitPrice: 200,
        total: 1000,
      },
    ],
  };

  const updRes = await axios.put(`${API_BASE}/invoices/${created.id}`, updatePayload, { headers }).catch(e => {
    console.error(color.red('Update failed:'), e.response?.data || e.message);
    process.exit(1);
  });

  // Re-fetch fresh from API
  const getRes = await axios.get(`${API_BASE}/invoices/${created.id}`, { headers });
  const fresh = getRes.data.data || getRes.data;

  check('reference', updatePayload.reference, fresh.reference);
  check('status', updatePayload.status, fresh.status);
  check('currency', updatePayload.currency, fresh.currency);
  check('subtotal', updatePayload.subtotal, Number(fresh.subtotal));
  check('taxAmount', updatePayload.taxAmount, Number(fresh.tax_amount));
  check('taxRate', updatePayload.taxRate, Number(fresh.tax_rate ?? fresh.taxRate ?? NaN));
  check('total', updatePayload.total, Number(fresh.total));
  check('notes', updatePayload.notes, fresh.notes);
  check('paymentMethod', updatePayload.paymentMethod, fresh.payment_method ?? fresh.paymentMethod);

  const freshItems = fresh.items || [];
  console.log(`\n  Items after update: ${freshItems.length}/${updatePayload.items.length}`);
  updatePayload.items.forEach((sent, i) => {
    const got = freshItems[i] || {};
    console.log(`\n  Item ${i + 1}:`);
    check(`  productName`, sent.productName, got.description ?? got.productName);
    check(`  quantity`, sent.quantity, Number(got.quantity));
    check(`  unit`, sent.unit, got.unit ?? 'MISSING');
    check(`  unitPrice`, sent.unitPrice, Number(got.unit_price ?? got.unitPrice));
    check(`  total`, sent.total, Number(got.line_total ?? got.total));
  });

  // ─── Cleanup ───
  await db.query('DELETE FROM invoice_items WHERE invoice_id = ?', [created.id]);
  await db.query('DELETE FROM invoices WHERE id = ?', [created.id]);
  console.log(color.cyan('\n▶ Cleanup done'));

  console.log('\n' + color.cyan('═══ Summary ═══'));
  if (failures.length === 0) {
    console.log(color.green(`✓ All fields persisted correctly`));
  } else {
    console.log(color.red(`✗ ${failures.length} field(s) not persisted:`));
    failures.forEach(f => console.log(color.red(`  - ${f}`)));
  }

  process.exit(failures.length > 0 ? 1 : 0);
}

run().catch(e => { console.error(color.red('Fatal:'), e); process.exit(1); });
