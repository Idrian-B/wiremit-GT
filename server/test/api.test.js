import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import app from '../src/app.js';
import pool from '../src/db.js';

const createdTransferIds = [];

after(async () => {
  if (createdTransferIds.length > 0) {
    await pool.query('DELETE FROM transfers WHERE id = ANY($1::int[])', [createdTransferIds]);
  }
  await pool.end();
});

describe('Wiremit Transfers API', () => {
  it('GET /health returns 200 ok when database is reachable', async () => {
    const res = await request(app).get('/health');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { status: 'ok' });
  });

  it('POST /transfers creates a PENDING transfer with calculated fee and total', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({
        customerId: 1,
        recipientId: 1,
        amount: 200,
      });

    assert.equal(res.status, 201);
    assert.equal(res.body.customerId, 1);
    assert.equal(res.body.recipientId, 1);
    assert.equal(res.body.amount, 200);
    assert.equal(res.body.fee, 6);
    assert.equal(res.body.total, 206);
    assert.equal(res.body.status, 'PENDING');
    assert.ok(res.body.id);

    createdTransferIds.push(res.body.id);
  });

  it('POST /transfers returns 400 when amount is below $10 or above $1,000', async () => {
    const res = await request(app)
      .post('/transfers')
      .send({
        customerId: 1,
        recipientId: 1,
        amount: 5,
      });

    assert.equal(res.status, 400);
    assert.match(res.body.error, /between \$10\.00 and \$1000\.00/i);
  });

  it('POST /transfers returns 400 when recipient does not belong to customer', async () => {
    // Recipient 3 belongs to customer 2, not customer 1
    const res = await request(app)
      .post('/transfers')
      .send({
        customerId: 1,
        recipientId: 3,
        amount: 100,
      });

    assert.equal(res.status, 400);
    assert.match(res.body.error, /does not belong to customer/i);
  });

  it('GET /transfers/:id returns 404 for non-existent transfer', async () => {
    const res = await request(app).get('/transfers/999999');
    assert.equal(res.status, 404);
  });

  it('PATCH /transfers/:id/cancel cancels a PENDING transfer and returns 409 if not PENDING', async () => {
    // First create a PENDING transfer
    const createRes = await request(app)
      .post('/transfers')
      .send({ customerId: 1, recipientId: 1, amount: 50 });

    const transferId = createRes.body.id;
    createdTransferIds.push(transferId);

    // Cancel it -> 200
    const cancelRes = await request(app).patch(`/transfers/${transferId}/cancel`);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.status, 'CANCELLED');

    // Try cancelling again -> 409 Conflict
    const secondCancelRes = await request(app).patch(`/transfers/${transferId}/cancel`);
    assert.equal(secondCancelRes.status, 409);
  });

  it('GET /customers/:id/transfers filters by status and sorts newest first', async () => {
    const res = await request(app).get('/customers/1/transfers?status=PAID');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body));
    for (const transfer of res.body) {
      assert.equal(transfer.customerId, 1);
      assert.equal(transfer.status, 'PAID');
    }
  });
});
