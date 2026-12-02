'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { PlusCircle, CreditCard, FileCheck, RotateCcw, RefreshCw } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { formatLkr } from '@/lib/utils';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Input,
  Modal,
  Select,
} from '@/components/ui/primitives';

export default function BillingPage() {
  const [folios, setFolios] = useState<any[]>([]);
  const [recon, setRecon] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [chargeTarget, setChargeTarget] = useState<any>(null);
  const [chargeForm, setChargeForm] = useState({
    category: 'FNB',
    description: '',
    quantity: 1,
    unitPrice: 0,
  });

  const [payTarget, setPayTarget] = useState<any>(null);
  const [payForm, setPayForm] = useState({
    paymentType: 'PARTIAL',
    method: 'BANK_TRANSFER',
    amount: 0,
    referenceNumber: '',
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [f, r] = await Promise.all([
        apiFetch('/billing/folios'),
        apiFetch('/billing/reconciliation').catch(() => null),
      ]);
      setFolios(f);
      setRecon(r);
    } catch (err: any) {
      setError(err?.message || 'Unable to load billing data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePostCharge = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chargeTarget) return;
    setError(null);
    try {
      await apiFetch(`/billing/folios/${chargeTarget.id}/charges`, {
        method: 'POST',
        body: JSON.stringify({
          ...chargeForm,
          quantity: Number(chargeForm.quantity),
          unitPrice: Number(chargeForm.unitPrice),
        }),
      });
      setChargeTarget(null);
      setChargeForm({ category: 'FNB', description: '', quantity: 1, unitPrice: 0 });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to post charge.');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setError(null);
    try {
      await apiFetch(`/billing/folios/${payTarget.id}/payments`, {
        method: 'POST',
        body: JSON.stringify({
          ...payForm,
          amount: Number(payForm.amount),
          idempotencyKey: `ui-${payTarget.id}-${Date.now()}`,
        }),
      });
      setPayTarget(null);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Failed to record payment.');
    }
  };

  const handleFinalizeInvoice = async (folioId: string) => {
    await apiFetch(`/billing/folios/${folioId}/invoices/issue`, { method: 'POST' });
    await loadData();
  };

  const handleRefundRequest = async (payment: any) => {
    const reason = prompt(`Refund reason for receipt ${payment.receiptNumber} (LKR ${payment.amount}):`);
    if (!reason) return;
    await apiFetch(`/billing/payments/${payment.id}/refund`, {
      method: 'POST',
      body: JSON.stringify({ amount: Number(payment.amount), reason }),
    });
    alert('Refund request submitted for Management approval.');
    await loadData();
  };

  return (
    <AppShell
      title="Guest Billing, Folios & Payments"
      breadcrumb="F02 & F03 Finance"
      actions={
        <>
          <div className="text-xs text-muted-foreground">
            Immutable payment ledger · Finalized invoices use controlled reversal entries.
          </div>
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </>
      }
    >
      {error && <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">{error}</div>}

      {/* Daily Reconciliation Summary */}
      {recon && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Total Payments Collected</div>
              <div className="mt-1 text-xl font-semibold text-primary">{formatLkr(recon.totalCollected)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Outstanding Guest Balances</div>
              <div className="mt-1 text-xl font-semibold text-amber-700 dark:text-amber-400">
                {formatLkr(recon.totalOutstanding)}
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Pending Refund Approvals</div>
              <div className="mt-1 text-xl font-semibold">{formatLkr(recon.totalRefundsPending)}</div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-4">
              <div className="text-xs text-muted-foreground">Collection by Method</div>
              <div className="mt-1 text-xs space-y-0.5">
                {Object.entries(recon.byMethod || {}).map(([method, amt]: any) => (
                  <div key={method} className="flex justify-between">
                    <span className="text-muted-foreground">{method.replace('_', ' ')}</span>
                    <span className="font-medium">{formatLkr(amt)}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Folios List */}
      <Card>
        <CardHeader>
          <CardTitle>Guest Folios ({folios.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {folios.length === 0 ? (
            <p className="py-8 text-center text-muted-foreground">No guest folios found.</p>
          ) : (
            folios.map((f) => (
              <div key={f.id} className="rounded-lg border border-border p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm">{f.folioNumber}</span>
                      <Badge variant={f.status === 'SETTLED' ? 'success' : 'gold'}>{f.status}</Badge>
                      <span className="text-muted-foreground">
                        {f.reservation?.reservationCode} · {f.reservation?.guest?.firstName} {f.reservation?.guest?.lastName}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="outline" onClick={() => setChargeTarget(f)}>
                      <PlusCircle className="h-3.5 w-3.5" /> Post Charge / Reversal
                    </Button>
                    <Button
                      size="sm"
                      onClick={() => {
                        setPayTarget(f);
                        setPayForm((p) => ({ ...p, amount: Math.max(0, Number(f.balanceDue)) }));
                      }}
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Record Payment
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleFinalizeInvoice(f.id)}>
                      <FileCheck className="h-3.5 w-3.5" /> Issue Invoice
                    </Button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded-md bg-muted/40 p-2.5">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Total Charges</div>
                    <div className="font-semibold">{formatLkr(f.totalCharges)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Total Paid</div>
                    <div className="font-semibold text-emerald-700 dark:text-emerald-400">{formatLkr(f.totalPaid)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Refunded</div>
                    <div className="font-semibold">{formatLkr(f.totalRefunded)}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Balance Due</div>
                    <div className="font-semibold text-primary">{formatLkr(f.balanceDue)}</div>
                  </div>
                </div>

                {f.payments?.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-[11px] font-semibold text-muted-foreground">Payment Receipts</div>
                    {f.payments.map((p: any) => (
                      <div key={p.id} className="flex items-center justify-between rounded border border-border px-2.5 py-1.5">
                        <div>
                          <span className="font-medium">{p.receiptNumber}</span> · {p.method} ({p.paymentType}) ·{' '}
                          <span className="text-muted-foreground">{p.referenceNumber || 'No ref'}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{formatLkr(p.amount)}</span>
                          <Button size="sm" variant="ghost" onClick={() => handleRefundRequest(p)} title="Request Refund">
                            <RotateCcw className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Post Charge Modal */}
      <Modal
        open={Boolean(chargeTarget)}
        onClose={() => setChargeTarget(null)}
        title={`Post Charge or Reversal — ${chargeTarget?.folioNumber || ''}`}
      >
        <form onSubmit={handlePostCharge} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Category</label>
            <Select value={chargeForm.category} onChange={(e) => setChargeForm({ ...chargeForm, category: e.target.value })}>
              <option value="FNB">Food &amp; Beverage</option>
              <option value="MEAL">Additional Meal</option>
              <option value="LAUNDRY">Laundry</option>
              <option value="TRANSPORT">Transportation</option>
              <option value="SERVICE">Additional Service</option>
              <option value="ADJUSTMENT">Controlled Adjustment (Credit/Debit)</option>
              <option value="REVERSAL">Controlled Reversal (Negative Amount)</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Description *</label>
            <Input required value={chargeForm.description} onChange={(e) => setChargeForm({ ...chargeForm, description: e.target.value })} placeholder="e.g. Airport transfer or dining bill" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Quantity</label>
              <Input type="number" step="1" min="1" value={chargeForm.quantity} onChange={(e) => setChargeForm({ ...chargeForm, quantity: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Unit Price (LKR)</label>
              <Input type="number" required value={chargeForm.unitPrice} onChange={(e) => setChargeForm({ ...chargeForm, unitPrice: Number(e.target.value) })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setChargeTarget(null)}>Cancel</Button>
            <Button type="submit">Post to Folio</Button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title={`Record Payment — ${payTarget?.folioNumber || ''}`}
        description="Never enter raw payment card numbers; record only the POS or bank reference."
      >
        <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Payment Type</label>
              <Select value={payForm.paymentType} onChange={(e) => setPayForm({ ...payForm, paymentType: e.target.value })}>
                <option value="ADVANCE">Advance Deposit</option>
                <option value="PARTIAL">Partial Payment</option>
                <option value="FULL">Full Settlement</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Payment Method</label>
              <Select value={payForm.method} onChange={(e) => setPayForm({ ...payForm, method: e.target.value })}>
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank Transfer</option>
                <option value="CARD">Credit / Debit Card (POS)</option>
                <option value="ONLINE_GATEWAY">Online Payment Gateway</option>
              </Select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Amount (LKR) *</label>
              <Input type="number" min={1} required value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Reference / Receipt #</label>
              <Input value={payForm.referenceNumber} onChange={(e) => setPayForm({ ...payForm, referenceNumber: e.target.value })} placeholder="Bank slip or POS auth code" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setPayTarget(null)}>Cancel</Button>
            <Button type="submit">Record Payment</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
