import db from '../src/db.js';

async function testConnection() {
  try {
    const res = await db.query('SELECT COUNT(*) AS customers FROM customers');
    console.log('Connected! Customer count:', res.rows[0].customers);
  } catch (err) {
    console.error('Database connection failed:', err.message);
  } finally {
    await db.end();
  }
}

testConnection();
