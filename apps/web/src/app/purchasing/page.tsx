'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, AlertTriangle, CheckCircle } from 'lucide-react';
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

export default function PurchasingPage() {
  const [tab, setTab] = useState<'expenses' | 'suppliers' | 'invoices' | 'pos'>('expenses');
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [invoices, setInvoices] = useState<any[]>([]);
  const [pos, setPos] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);

  const [expOpen, setExpOpen] = useState(false);
  const [supOpen, setSupOpen] = useState(false);
  const [invOpen, setInvOpen] = useState(false);

  const todayIso = new Date().toISOString().slice(0, 10);
  const [expForm, setExpForm] = useState({ category: 'Utilities & Solar', description: '', amount: 0, expenseDate: todayIso });
  const [supForm, setSupForm] = useState({ name: '', contactName: '', email: '', phone: '', category: 'Food & Produce' });
  const [invForm, setInvForm] = useState({ supplierId: '', invoiceNumber: '', amount: 0, dueDate: todayIso });

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [s, e, i, p] = await Promise.all([
        apiFetch('/purchasing/suppliers'),
        apiFetch('/purchasing/expenses'),
        apiFetch('/purchasing/supplier-invoices'),
        apiFetch('/purchasing/purchase-orders'),
      ]);
      setSuppliers(s);
      setExpenses(e);
      setInvoices(i);
      setPos(p);
      if (s.length && !invForm.supplierId) {
        setInvForm((f) => ({ ...f, supplierId: s[0].id }));
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to load purchasing & expense records.');
    }
  }, [invForm.supplierId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/purchasing/expenses', {
      method: 'POST',
      body: JSON.stringify({ ...expForm, amount: Number(expForm.amount) }),
    });
    setExpOpen(false);
    setExpForm({ category: 'Utilities & Solar', description: '', amount: 0, expenseDate: todayIso });
    await loadAll();
  };

  const handleCreateSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/purchasing/suppliers', { method: 'POST', body: JSON.stringify(supForm) });
    setSupOpen(false);
    setSupForm({ name: '', contactName: '', email: '', phone: '', category: 'Food & Produce' });
    await loadAll();
  };

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/purchasing/supplier-invoices', {
        method: 'POST',
        body: JSON.stringify({ ...invForm, amount: Number(invForm.amount) }),
      });
      setInvOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to log supplier invoice.');
    }
  };

  const handlePayInvoice = async (inv: any) => {
    const remaining = Number(inv.amount) - Number(inv.paidAmount);
    const val = prompt(`Enter payment amount (max LKR ${remaining}):`, String(remaining));
    if (!val) return;
    await apiFetch(`/purchasing/supplier-invoices/${inv.id}/pay`, {
      method: 'POST',
      body: JSON.stringify({ paymentAmount: Number(val) }),
    });
    await loadAll();
  };

  return (
    <AppShell
      title="Expenses, Suppliers & Purchasing"
      breadcrumb="A01 Purchasing"
      actions={
        <>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant={tab === 'expenses' ? 'default' : 'outline'} onClick={() => setTab('expenses')}>
              Expenses ({expenses.length})
            </Button>
            <Button size="sm" variant={tab === 'suppliers' ? 'default' : 'outline'} onClick={() => setTab('suppliers')}>
              Suppliers ({suppliers.length})
            </Button>
            <Button size="sm" variant={tab === 'invoices' ? 'default' : 'outline'} onClick={() => setTab('invoices')}>
              Supplier Invoices ({invoices.length})
            </Button>
            <Button size="sm" variant={tab === 'pos' ? 'default' : 'outline'} onClick={() => setTab('pos')}>
              Purchase Orders ({pos.length})
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => setSupOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Supplier
            </Button>
            <Button size="sm" variant="outline" onClick={() => setInvOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Supplier Invoice
            </Button>
            <Button size="sm" onClick={() => setExpOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Record Expense
            </Button>
          </div>
        </>
      }
    >
      {error && <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">{error}</div>}

      {tab === 'expenses' && (
        <Card>
          <CardHeader>
            <CardTitle>Operating Expenses (Expenses ≥ LKR 50,000 require Management approval)</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-xs">
            {expenses.map((e) => (
              <div key={e.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">{e.category}</span>
                    <Badge variant={e.status === 'APPROVED' ? 'success' : 'gold'}>{e.status}</Badge>
                    {e.isUnusual && (
                      <Badge variant="destructive" className="gap-1">
                        <AlertTriangle className="h-3 w-3" /> Unusual Spike
                      </Badge>
                    )}
                  </div>
                  <div className="text-muted-foreground">{e.description} · {e.expenseDate?.slice(0, 10)}</div>
                </div>
                <div className="font-semibold text-sm">{formatLkr(e.amount)}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'suppliers' && (
        <Card>
          <CardHeader><CardTitle>Registered Suppliers</CardTitle></CardHeader>
          <CardContent className="divide-y divide-border text-xs">
            {suppliers.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="font-semibold text-sm">{s.name}</div>
                  <div className="text-muted-foreground">
                    {s.category} · {s.contactName || '—'} · {s.phone || s.email || '—'}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-muted-foreground">Outstanding Payable</div>
                  <div className="font-semibold text-primary">{formatLkr(s.outstandingBalance)}</div>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'invoices' && (
        <Card>
          <CardHeader><CardTitle>Supplier Invoices (Duplicate Invoice Prevention Active)</CardTitle></CardHeader>
          <CardContent className="divide-y divide-border text-xs">
            {invoices.map((i) => (
              <div key={i.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="font-semibold">{i.invoiceNumber} — {i.supplier?.name}</div>
                  <div className="text-muted-foreground">
                    Total: {formatLkr(i.amount)} · Paid: {formatLkr(i.paidAmount)} · Due: {i.dueDate?.slice(0, 10) || '—'}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge variant={i.status === 'PAID' ? 'success' : 'gold'}>{i.status}</Badge>
                  {i.status !== 'PAID' && (
                    <Button size="sm" variant="outline" onClick={() => handlePayInvoice(i)}>
                      <CheckCircle className="h-3.5 w-3.5" /> Record Payment
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {tab === 'pos' && (
        <Card>
          <CardHeader><CardTitle>Purchase Orders</CardTitle></CardHeader>
          <CardContent className="divide-y divide-border text-xs">
            {pos.map((p) => (
              <div key={p.id} className="flex items-center justify-between py-3">
                <div>
                  <div className="font-semibold">{p.poNumber} · {p.supplier?.name}</div>
                  <div className="text-muted-foreground">{Array.isArray(p.items) ? p.items.length : 0} line item(s)</div>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold">{formatLkr(p.totalAmount)}</span>
                  <Badge variant="secondary">{p.status}</Badge>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Expense Modal */}
      <Modal open={expOpen} onClose={() => setExpOpen(false)} title="Record Operating Expense">
        <form onSubmit={handleCreateExpense} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Category</label>
            <Select value={expForm.category} onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}>
              <option value="Utilities & Solar">Utilities &amp; Solar</option>
              <option value="Kitchen & Groceries">Kitchen &amp; Groceries</option>
              <option value="Housekeeping Supplies">Housekeeping Supplies</option>
              <option value="Maintenance & Repairs">Maintenance &amp; Repairs</option>
              <option value="Staff & Payroll">Staff &amp; Payroll</option>
              <option value="Marketing & OTA Fees">Marketing &amp; OTA Fees</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Description *</label>
            <Input required value={expForm.description} onChange={(e) => setExpForm({ ...expForm, description: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Amount (LKR) *</label>
              <Input type="number" min={1} required value={expForm.amount} onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Expense Date</label>
              <Input type="date" required value={expForm.expenseDate} onChange={(e) => setExpForm({ ...expForm, expenseDate: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setExpOpen(false)}>Cancel</Button>
            <Button type="submit">Save Expense</Button>
          </div>
        </form>
      </Modal>

      {/* Supplier Modal */}
      <Modal open={supOpen} onClose={() => setSupOpen(false)} title="Register Supplier">
        <form onSubmit={handleCreateSupplier} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Supplier Name *</label>
            <Input required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Contact Person</label>
              <Input value={supForm.contactName} onChange={(e) => setSupForm({ ...supForm, contactName: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Category</label>
              <Input value={supForm.category} onChange={(e) => setSupForm({ ...supForm, category: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Phone</label>
              <Input value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Email</label>
              <Input type="email" value={supForm.email} onChange={(e) => setSupForm({ ...supForm, email: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setSupOpen(false)}>Cancel</Button>
            <Button type="submit">Save Supplier</Button>
          </div>
        </form>
      </Modal>

      {/* Supplier Invoice Modal */}
      <Modal open={invOpen} onClose={() => setInvOpen(false)} title="Log Supplier Invoice">
        <form onSubmit={handleCreateInvoice} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Supplier</label>
            <Select value={invForm.supplierId} onChange={(e) => setInvForm({ ...invForm, supplierId: e.target.value })}>
              {suppliers.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Invoice Number *</label>
              <Input required value={invForm.invoiceNumber} onChange={(e) => setInvForm({ ...invForm, invoiceNumber: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Amount (LKR) *</label>
              <Input type="number" min={1} required value={invForm.amount} onChange={(e) => setInvForm({ ...invForm, amount: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">Due Date</label>
            <Input type="date" value={invForm.dueDate} onChange={(e) => setInvForm({ ...invForm, dueDate: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setInvOpen(false)}>Cancel</Button>
            <Button type="submit">Save Invoice</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
