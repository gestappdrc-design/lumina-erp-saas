/**
 * Script de diagnostic pour vérifier le chargement des factures
 * À exécuter dans la console du navigateur (F12)
 */

console.log('🔍 DIAGNOSTIC: Vérification du chargement des factures\n');

// 1. Vérifier l'authentification
const token = localStorage.getItem('lumina_auth_token');
const user = localStorage.getItem('lumina_user');

console.log('1️⃣ AUTHENTIFICATION:');
console.log('   Token présent:', !!token);
console.log('   User:', user ? JSON.parse(user) : 'Non connecté');

if (!token) {
  console.error('❌ Pas de token d\'authentification! Vous devez vous connecter.');
} else {
  // 2. Tester l'API directement
  console.log('\n2️⃣ TEST API:');
  fetch('http://localhost:5001/api/v1/invoices', {
    headers: {
      'Authorization': `Bearer ${token}`
    }
  })
  .then(res => {
    console.log('   Status:', res.status);
    if (res.status !== 200) {
      console.error('❌ Erreur HTTP:', res.status);
    }
    return res.json();
  })
  .then(data => {
    console.log('   Response:', data);
    console.log('   Success:', data.success);
    console.log('   Data is array:', Array.isArray(data.data));
    console.log('   Number of invoices:', data.data ? data.data.length : 0);
    
    if (data.data && data.data.length > 0) {
      console.log('\n3️⃣ PREMIÈRE FACTURE:');
      console.log('   Raw data:', data.data[0]);
      console.log('   - reference:', data.data[0].reference);
      console.log('   - tenant_id:', data.data[0].tenant_id);
      console.log('   - partner_name:', data.data[0].partner_name);
      console.log('   - total:', data.data[0].total);
      console.log('   - items:', data.data[0].items);
      
      if (data.data[0].items && data.data[0].items.length > 0) {
        console.log('\n4️⃣ PREMIER ITEM:');
        console.log('   Raw item:', data.data[0].items[0]);
        console.log('   - description:', data.data[0].items[0].description);
        console.log('   - quantity:', data.data[0].items[0].quantity);
        console.log('   - unit_price:', data.data[0].items[0].unit_price);
        console.log('   - line_total:', data.data[0].items[0].line_total);
      }
    }
  })
  .catch(err => {
    console.error('❌ Erreur API:', err);
  });
}

console.log('\n5️⃣ INSTRUCTIONS:');
console.log('   Si vous voyez des données ci-dessus, l\'API fonctionne.');
console.log('   Vérifiez maintenant les logs de React avec: console.log dans DataContext');
