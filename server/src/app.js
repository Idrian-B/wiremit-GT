import express from 'express';
import cors from 'cors';
import pool from './db.js';
import { calculateTransferTotals } from './fee.js';

const app = express();
app.use(cors());
app.use(express.json());

const router = express.Router();
const VALID_STATUSES = ['PENDING', 'PAID', 'FAILED', 'CANCELLED'];

function parseId(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0 ? num : null;
}

function formatTransfer(row) {
  return {
    id: row.id,
    customerId: row.customer_id,
    recipientId: row.recipient_id,
    recipientName: row.recipient_name || undefined,
    amount: Number(row.amount),
    fee: Number(row.fee),
    total: Number(row.total),
    status: row.status,
    createdAt: row.created_at,
  };
}

// 1. GET /health
router.get('/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        return res.status(200).json({ status: 'ok' });
    } catch (error) {
        return res.status(503).json({
            status: 'error',
            message: 'Database connection failed'
        });
    };
});

// 2. POST /transfers
router.post('/transfers', async (req, res, next) => {
    try {
        const customerId = parseId(req.body?.customerId);
        const recipientId = parseId(req.body?.recipientId);
        const amount = req.body?.amount

        if (!customerId) {
            return res.status(400).json({ error: 'customerId must be a positive integer.' });
        }

        if (!recipientId) {
            return res.status(400).json({ error: 'recipientId must be a positive integer.' });
        }

        // validate amount and compute fee + total using Task 2 function
        let totals;
        try {
            totals = calculateTransferTotals(amount);

        } catch (error) {
            return res.status(400).json({ error: error.message })
        }

        // verify customer exists
        const customerResult = await pool.query(
            `SELECT id FROM customers WHERE id = $1`,
            [customerId]
        );
        if (customerResult.rowCount === 0) {
            return res.status(400).json({ error: `Customer ${customerId} does not exist.` });
        }

        // verify recipient exist AND belongs to this customer
        const recipientResult = await pool.query(
            'SELECT id FROM recipients WHERE id = $1 and customer_id = $2',
            [recipientId, customerId]
        )

        if (recipientResult.rowCount === 0) {
            return res.status(400).json({
                error: `Recipient ${recipientId} does not exist or does not belong to customer ${customerId}.`,
            });
        }

        // Insert transfer as PENDING
        const insertResult = await pool.query(
            `INSERT INTO transfers (customer_id, recipient_id, amount, fee, total, status)
            VALUES ($1, $2, $3, $4, $5, 'PENDING')
            RETURNING id, customer_id, recipient_id, amount, fee, total, status, created_at`,
            [customerId, recipientId, totals.amount.toFixed(2), totals.fee.toFixed(2), totals.total.toFixed(2)]
        )

        return res.status(201).json(formatTransfer(insertResult.rows[0]));

    } catch (error) {
        next(error);
    }
});

// 3. GET /transfers/:id
router.get('/transfers/:id', async (req, res) => {
    try {
        const transferId = parseId(req.params.id);
        if (!transferId) {
            return res.status(400).json({ error: 'Invalid transfer ID.' });
        }

        const result = await pool.query(
            `SELECT id, customer_id, recipient_id, amount, fee, total, status, created_at FROM transfers WHERE id = $1`,
            [transferId]
        )

        if (result.rowCount === 0) {
            return res.status(404).json({ error: `Transfer ${transferId} not found.` });
        }

        return res.status(200).json(formatTransfer(result.rows[0]));
    } catch (error) {
        next(error)
    }
});

// 4. PATCH /transfers/:id/cancel
router.patch('/transfers/:id/cancel', async (req, res, next) => {
    try {
        const transferId = parseId(req.params.id);
        if (!transferId) {
            return res.status(400).json({ error: 'Invalid transfer ID.' });
        }

        // Atomically cancel only if status is currently PENDING
        const updateResult = await pool.query(
            `UPDATE transfers
            SET status = 'CANCELLED'
            WHERE id = $1 AND status = 'PENDING'
            RETURNING id, customer_id, recipient_id, amount, fee, total, status, created_at`,
            [transferId]
        )

        if (updateResult.rowCount > 0) {
            return res.status(200).json(formatTransfer(updateResult.rows[0]));
        }

        // check whether transfer exists at all or is in a non-PENDING state
        const existingResult = await pool.query(
            'SELECT status FROM transfers WHERE id = $1',
            [transferId]
        );

        if (existingResult.rowCount === 0) {
            return res.status(404).json({ error: `Transfer ${transferId} not found.` });
        }

        return res.status(409).json({
            error: `Cannot cancel transfer with status ${existingResult.rows[0].status}. Only PENDING transfers can be cancelled.`,
        });
    } catch (error) {
        next(error);
    }
});

// 5. GET /customers/:id/transfers
router.get('/customers/:id/transfers', async (req, res, next) => {
    try {
        const customerId = parseId(req.params.id);
        if (!customerId) {
            return res.status(400).json({ error: 'Invalid customer ID.' });
        }

        const statusFilter = req.query.status ? String(req.query.status).toUpperCase() : null;
        if (statusFilter && !VALID_STATUSES.includes(statusFilter)) {
            return res.status(400).json({
                error: `Invalid status filter. Must be one of: ${VALID_STATUSES.join(', ')}.`,
            });
        }

        const customerCheck = await pool.query(
            'SELECT id FROM customers WHERE id = $1',
            [customerId]
        );
        if (customerCheck.rowCount === 0) {
            return res.status(404).json({ error: `Customer ${customerId} not found.` });
        };

        let queryText = `
        SELECT id, customer_id, recipient_id, amount, fee, total, status, created_at
        FROM transfers
        WHERE customer_id = $1
        `;
        const params = [customerId];

        if (statusFilter) {
            queryText += ' AND status = $2';
            params.push(statusFilter)
        }

        queryText += ' ORDER BY created_at DESC, id DESC';

        const result = await pool.query(queryText, params);
        return res.status(200).json(result.rows.map(formatTransfer));
    } catch (error) {
        next(res);
    }
});

router.get('/customers', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, full_name, email FROM customers ORDER BY id ASC'
    );
    return res.status(200).json(
      result.rows.map((r) => ({ id: r.id, fullName: r.full_name, email: r.email }))
    );
  } catch (err) {
    next(err);
  }
});

router.get('/customers/:id/recipients', async (req, res, next) => {
  try {
    const customerId = parseId(req.params.id);
    if (!customerId) {
      return res.status(400).json({ error: 'Invalid customer ID.' });
    }

    const result = await pool.query(
      'SELECT id, full_name, account_number FROM recipients WHERE customer_id = $1 ORDER BY id ASC',
      [customerId]
    );
    return res.status(200).json(
      result.rows.map((r) => ({
        id: r.id,
        fullName: r.full_name,
        accountNumber: r.account_number,
      }))
    );
  } catch (err) {
    next(err);
  }
});

// Global error handler
app.use('/', router);
app.use('/api', router);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error.' });
});

export default app;