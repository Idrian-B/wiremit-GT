import { useState, useEffect, useMemo, useCallback } from 'react';
import axios from 'axios';
import './App.css';

const api = axios.create({
  baseURL: process.env.REACT_APP_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});


function calculateFeePreview(amountStr) {
  const amount = parseFloat(amountStr);
  if (!Number.isFinite(amount) || amount < 10 || amount > 1000) {
    return null;
  }
  const amountCents = Math.round(amount * 100);
  const feeCents = Math.max(200, Math.round(amountCents * 0.03));
  const totalCents = amountCents + feeCents;
  return {
    amount: (amountCents / 100).toFixed(2),
    fee: (feeCents / 100).toFixed(2),
    total: (totalCents / 100).toFixed(2),
  };
}

export default function App() {
  const [customers, setCustomers] = useState([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [recipients, setRecipients] = useState([]);
  const [selectedRecipientId, setSelectedRecipientId] = useState('');
  const [amount, setAmount] = useState('100.00');
  const [transfers, setTransfers] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const preview = useMemo(() => calculateFeePreview(amount), [amount]);

  // Load customers on initial mount
  useEffect(() => {
    api
      .get('/customers')
      .then(({ data }) => {
        setCustomers(data);
        if (data.length > 0) {
          setSelectedCustomerId(String(data[0].id));
        }
      })
      .catch(() => {
        setFeedback({ type: 'error', text: 'Failed to load customers.' });
      });
  }, []);

  // Load saved recipients when the active customer changes
  useEffect(() => {
    if (!selectedCustomerId) return;
    setFeedback(null);

    api
      .get(`/customers/${selectedCustomerId}/recipients`)
      .then(({ data }) => {
        setRecipients(data);
        setSelectedRecipientId(data.length > 0 ? String(data[0].id) : '');
      })
      .catch(() => {
        setRecipients([]);
      });
  }, [selectedCustomerId]);

  // Load customer transfers (supports optional status filter)
  const loadTransfers = useCallback(async () => {
    if (!selectedCustomerId) return;
    try {
      const params = statusFilter ? { status: statusFilter } : {};
      const { data } = await api.get(`/customers/${selectedCustomerId}/transfers`, { params });
      setTransfers(data);
    } catch {
      setTransfers([]);
    }
  }, [selectedCustomerId, statusFilter]);

  useEffect(() => {
    loadTransfers();
  }, [loadTransfers]);

  // Create a new transfer
  async function handleCreateTransfer(e) {
    e.preventDefault();
    setFeedback(null);
    setSubmitting(true);

    try {
      const { data } = await api.post('/transfers', {
        customerId: Number(selectedCustomerId),
        recipientId: Number(selectedRecipientId),
        amount: Number(amount),
      });

      setFeedback({
        type: 'success',
        text: `Transfer #${data.id} created ($${data.total.toFixed(2)} total).`,
      });
      await loadTransfers();
    } catch (err) {
      const message =
        err.response?.data?.error || 'Network error while sending transfer.';
      setFeedback({ type: 'error', text: message });
    } finally {
      setSubmitting(false);
    }
  }

  // Cancel a PENDING transfer
  async function handleCancelTransfer(transferId) {
    setFeedback(null);
    try {
      await api.patch(`/transfers/${transferId}/cancel`);
      setFeedback({ type: 'success', text: `Transfer #${transferId} cancelled.` });
      await loadTransfers();
    } catch (err) {
      const message =
        err.response?.data?.error || 'Network error while cancelling transfer.';
      setFeedback({ type: 'error', text: message });
    }
  }

  return (
    <div className="app">
      <header className="topbar">
        <div className="container topbar-inner">
          <div>
            <h1>Wiremit Transfers</h1>
            <p className="subtitle">Send USD to saved recipients · 3% fee ($2.00 min)</p>
          </div>
          <div className="customer-picker">
            <label htmlFor="customerSelect">Active Customer</label>
            <select
              id="customerSelect"
              value={selectedCustomerId}
              onChange={(e) => setSelectedCustomerId(e.target.value)}
            >
              {customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.fullName} (#{c.id})
                </option>
              ))}
            </select>
          </div>
        </div>
      </header>

      <main className="container grid">
        <section className="card">
          <h2>New Transfer</h2>
          <form onSubmit={handleCreateTransfer} noValidate>
            <div className="field">
              <label htmlFor="recipientSelect">Saved Recipient</label>
              <select
                id="recipientSelect"
                value={selectedRecipientId}
                onChange={(e) => setSelectedRecipientId(e.target.value)}
                disabled={recipients.length === 0}
              >
                {recipients.length === 0 ? (
                  <option value="">No saved recipients</option>
                ) : (
                  recipients.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.fullName} ({r.accountNumber})
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="field">
              <label htmlFor="amountInput">Amount (USD 10.00 – 1,000.00)</label>
              <input
                id="amountInput"
                type="number"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="100.00"
              />
            </div>

            <div className="breakdown">
              <div className="row">
                <span>Transfer Amount</span>
                <strong>{preview ? `$${preview.amount}` : '--'}</strong>
              </div>
              <div className="row">
                <span>Wiremit Fee (3%, min $2.00)</span>
                <strong>{preview ? `$${preview.fee}` : '--'}</strong>
              </div>
              <div className="row total">
                <span>Total You Pay</span>
                <strong>{preview ? `$${preview.total}` : '--'}</strong>
              </div>
            </div>

            <button
              type="submit"
              className="btn-primary"
              disabled={submitting || recipients.length === 0}
            >
              {submitting ? 'Sending...' : 'Send Transfer'}
            </button>

            {feedback && (
              <p className={`message ${feedback.type}`} role="alert">
                {feedback.text}
              </p>
            )}
          </form>
        </section>

        <section className="card">
          <div className="card-header">
            <h2>Transfer History</h2>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter transfers by status"
            >
              <option value="">All Statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="PAID">PAID</option>
              <option value="FAILED">FAILED</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>

          {transfers.length === 0 ? (
            <p className="muted">No transfers found for this filter.</p>
          ) : (
            <div className="transfers-list">
              {transfers.map((t) => (
                <div key={t.id} className="transfer-item">
                  <div className="transfer-main">
                    <div className="transfer-title">
                      #{t.id} · To {t.recipientName || `Recipient #${t.recipientId}`} · $
                      {t.amount.toFixed(2)}
                    </div>
                    <div className="transfer-meta">
                      Fee: ${t.fee.toFixed(2)} · Total Paid: ${t.total.toFixed(2)} ·{' '}
                      {new Date(t.createdAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="transfer-actions">
                    <span className={`badge ${t.status}`}>{t.status}</span>
                    {t.status === 'PENDING' && (
                      <button
                        type="button"
                        className="btn-cancel"
                        onClick={() => handleCancelTransfer(t.id)}
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
