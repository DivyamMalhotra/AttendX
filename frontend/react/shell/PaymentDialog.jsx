// "Pay Semester Fees": confirm what is owed, pick full or part payment, pay, then show the verified result.
// The amount sent to the server is only a request: the server recomputes and enforces the outstanding balance.
import { useState } from 'react';
import { openModal, DialogFooter, useDialogError } from './Dialog.jsx';
import { Icon, Notice } from '../components/ui.jsx';
import { feesApi } from '../../public/js/api/endpoints.js';
import { toast } from './Toast.jsx';
import { formatMoney, parseRupees, formatDate } from '../../public/js/utils/format.js';

const CHECKOUT_SRC = 'https://checkout.razorpay.com/v1/checkout.js';

function loadCheckoutScript() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = CHECKOUT_SRC;
    s.onload = resolve;
    s.onerror = () => reject(new Error('The payment window could not be loaded. Check your connection.'));
    document.head.appendChild(s);
  });
}

/** The real gateway (Razorpay). Resolves with the final payment object once the server has verified it. */
async function razorpayGateway(checkout, college) {
  await loadCheckoutScript();
  return new Promise((resolve, reject) => {
    const settle = async () => { try { resolve(await feesApi.sync(checkout.orderId)); } catch (e) { reject(e); } };
    const rz = new window.Razorpay({
      key: checkout.keyId, order_id: checkout.orderId, amount: checkout.amountPaise, currency: checkout.currency,
      name: college, description: 'Semester fee', prefill: checkout.prefill,
      handler: async response => {
        try { resolve(await feesApi.verify(checkout.orderId, { paymentId: response.razorpay_payment_id, signature: response.razorpay_signature })); } catch (err) { reject(err); }
      },
      modal: { ondismiss: settle }
    });
    rz.on('payment.failed', settle);
    rz.open();
  });
}

/* ------------------------------------------------------------------ the steps */

function Summary({ fee }) {
  const charge = fee.category && fee.category !== 'semester';
  const row = (label, value) => <div className="row"><span>{label}</span><span>{value}</span></div>;
  return (
    <>
      <div className="pay-summary">
        {row('Academic session', fee.academicSession?.name || '—')}
        {row(charge ? 'Charge' : 'Semester', charge ? (fee.description || fee.category) : `Semester ${fee.semesterNumber}`)}
        {row(charge ? 'Total amount' : 'Total semester fee', formatMoney(fee.totalPayablePaise))}
        {row('Already paid', formatMoney(fee.paidPaise))}
        {row('Outstanding amount', formatMoney(fee.outstandingPaise))}
      </div>
      {fee.dueDate && <p className="small muted" style={{ marginTop: -6 }}>Due by {formatDate(fee.dueDate)}</p>}
    </>
  );
}

function Result({ payment }) {
  const wait = <div className="confirm-icon pending"><Icon name="clock" /></div>;
  if (payment.status === 'success') {
    return (
      <div className="confirm-screen">
        <div className="confirm-icon"><Icon name="check" /></div>
        <h2>Payment successful</h2>
        <p>{formatMoney(payment.amountPaise)} received{payment.simulated ? ' (simulated test payment)' : ''}.</p>
        {payment.needsReview
          ? <Notice tone="warning" title="Needs administrator review">Your payment was verified but could not be applied automatically. The college office will reconcile it; no receipt is issued until then.</Notice>
          : (
            <dl className="kv" style={{ textAlign: 'left', maxWidth: 360, margin: '0 auto 18px' }}>
              <dt>Receipt no.</dt><dd>{payment.receiptNo || 'Being generated…'}</dd>
              <dt>Transaction ID</dt><dd className="small">{payment.id}</dd>
              <dt>Balance now</dt><dd>{payment.balanceAfterPaise === null ? '—' : formatMoney(payment.balanceAfterPaise)}</dd>
            </dl>
          )}
      </div>
    );
  }
  if (payment.status === 'pending') {
    return <div className="confirm-screen">{wait}<h2>Payment is being confirmed</h2><p>The bank has not confirmed this payment yet. Nothing has been added to your fee record. Check again in a few minutes — a receipt is issued only after the payment is verified.</p></div>;
  }
  if (payment.status === 'failed' || payment.status === 'cancelled') {
    return (
      <div className="confirm-screen"><div className="confirm-icon failed"><Icon name="x" /></div><h2>Payment {payment.status === 'failed' ? 'failed' : 'cancelled'}</h2>
        <p>{payment.failureReason || 'No money was taken and your fee balance is unchanged.'}</p></div>
    );
  }
  return <div className="confirm-screen">{wait}<h2>Payment not completed yet</h2><p>If you were charged, use “Check status” in Payment History in a few minutes.</p></div>;
}

function Payment({ fee, partialAllowed, collegeName, close, onDone }) {
  const outstanding = fee.outstandingPaise;
  const [step, setStep] = useState({ name: 'form' });   // form | opening | simulator | result | failed
  const [mode, setMode] = useState('full');
  const [amount, setAmount] = useState('');
  const setError = useDialogError();
  const [busy, setBusy] = useState(false);
  const finish = () => { close(); onDone(); };

  async function begin() {
    setError('');
    const body = { assignmentId: fee.id };
    if (mode === 'part') {
      const paise = parseRupees(amount);
      if (paise === null || paise < 100) return setError('Enter a valid amount of at least ₹1.');
      if (paise > outstanding) return setError(`The amount cannot exceed ${formatMoney(outstanding)}.`);
      body.amountPaise = paise;
    }
    setBusy(true);
    let order;
    try { order = await feesApi.createOrder(body); } catch (err) { setBusy(false); return setError(err.message); }
    setBusy(false);
    if (order.checkout.simulated) return setStep({ name: 'simulator', order });
    setStep({ name: 'opening' });
    try { setStep({ name: 'result', payment: await razorpayGateway(order.checkout, collegeName) }); } catch (err) { setStep({ name: 'failed', message: err.message }); }
  }

  async function simulate(outcome, order) {
    setBusy(true); setError('');
    const id = order.payment.orderId;
    try {
      if (outcome === 'cancel') return setStep({ name: 'result', payment: await feesApi.cancel(id) });
      const sim = await feesApi.simulate(id, outcome);
      setStep({ name: 'result', payment: await feesApi.verify(id, { paymentId: sim.paymentId, signature: sim.signature }) });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function again(payment) {
    setBusy(true);
    try { setStep({ name: 'result', payment: await feesApi.sync(payment.orderId) }); } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  }
  async function receipt(payment) {
    setBusy(true);
    try {
      const history = await feesApi.history();
      const row = history.transactions.find(t => t.providerOrderId === payment.orderId);
      if (row && row.receiptId) await feesApi.receipt(row.receiptId); else toast('Receipt is not ready yet.', 'error');
    } catch (err) { toast(err.message, 'error'); } finally { setBusy(false); }
  }

  if (step.name === 'form') {
    return (
      <>
        <Summary fee={fee} />
        <form onSubmit={e => e.preventDefault()}>
          <label className="radio-card"><input type="radio" name="mode" value="full" checked={mode === 'full'} onChange={() => setMode('full')} />
            <span><b>Pay full outstanding</b><br /><span className="small muted">{formatMoney(outstanding)}</span></span></label>
          {partialAllowed && (
            <label className="radio-card"><input type="radio" name="mode" value="part" checked={mode === 'part'} onChange={() => setMode('part')} />
              <span style={{ flex: 1 }}><b>Pay a part now</b>
                <div className="field" style={{ margin: '8px 0 0' }}>
                  <div className="input-prefix"><span>₹</span>
                    <input type="text" name="amount" inputMode="decimal" placeholder="e.g. 25000" aria-label="Amount in rupees" disabled={mode !== 'part'} value={amount} onChange={e => setAmount(e.target.value)} /></div>
                  <div className="field-hint">Between ₹1 and {formatMoney(outstanding)}. The rest stays outstanding.</div>
                </div></span></label>
          )}
          <p className="small muted">Payment methods (cards, UPI, net banking, wallets) are offered by the payment gateway on the next step. AttendX never sees or stores your card or bank details.</p>
        </form>
        <DialogFooter>
          <button type="button" className="btn btn-ghost" data-close onClick={close}>Cancel</button>
          <button type="button" className="btn btn-primary" data-confirm disabled={busy} onClick={begin}>{busy ? <span className="spinner" /> : 'Continue to payment'}</button>
        </DialogFooter>
      </>
    );
  }
  if (step.name === 'opening') return <div className="confirm-screen"><div className="spinner" style={{ width: 28, height: 28 }} /><p className="mt-12">Opening secure payment…</p></div>;
  if (step.name === 'simulator') {
    const choose = (outcome, label, cls) => <button type="button" className={`btn ${cls}`} data-out={outcome} disabled={busy} onClick={() => simulate(outcome, step.order)}>{label}</button>;
    return (
      <>
        <div className="sim-panel">
          <div className="notice-title">SIMULATED PAYMENT — no real money moves</div>
          <p className="small" style={{ margin: '6px 0 0' }}>This server is running the payment <b>simulator</b> (development mode). Choose what the pretend bank should do for {formatMoney(step.order.checkout.amountPaise)}.</p>
          <div className="sim-actions">
            {choose('success', 'Simulate successful payment', 'btn-success')}
            {choose('authorized', 'Simulate pending payment', 'btn-outline')}
            {choose('failure', 'Simulate failed payment', 'btn-danger-soft')}
            {choose('cancel', 'Close without paying', 'btn-ghost')}
          </div>
        </div>
      </>
    );
  }
  if (step.name === 'failed') {
    return (
      <>
        <div className="confirm-screen"><div className="confirm-icon failed"><Icon name="x" /></div><h2>Payment could not be completed</h2><p>{step.message}</p></div>
        <DialogFooter><button type="button" className="btn btn-primary" data-act="close" onClick={finish}>Close</button></DialogFooter>
      </>
    );
  }
  const { payment } = step;
  return (
    <>
      <Result payment={payment} />
      <DialogFooter>
        {payment.status === 'pending' && <button type="button" className="btn btn-outline" data-act="sync" disabled={busy} onClick={() => again(payment)}>Check status</button>}
        {payment.status === 'success' && payment.receiptNo && <button type="button" className="btn btn-outline" data-act="receipt" disabled={busy} onClick={() => receipt(payment)}><Icon name="download" /> Download receipt</button>}
        <button type="button" className="btn btn-primary" data-act="done" onClick={finish}>Done</button>
      </DialogFooter>
    </>
  );
}

export const startPayment = ({ fee, partialAllowed, collegeName, onDone }) => openModal({
  title: 'Pay Semester Fees', footer: 'custom',
  body: ({ close }) => <Payment fee={fee} partialAllowed={partialAllowed} collegeName={collegeName} close={close} onDone={onDone} />
});
