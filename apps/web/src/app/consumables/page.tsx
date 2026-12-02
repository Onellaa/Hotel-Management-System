'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Plus, ArrowDownToLine, ArrowUpFromLine, AlertTriangle, Utensils } from 'lucide-react';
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

export default function ConsumablesPage() {
  const [overview, setOverview] = useState<any>(null);
  const [forecast, setForecast] = useState<any>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [moveTarget, setMoveTarget] = useState<any>(null);

  const [itemForm, setItemForm] = useState({
    name: '',
    category: 'FOOD',
    unit: 'kg',
    currentStock: 0,
    minThreshold: 5,
    unitCost: 0,
    expiryDate: '',
  });

  const [moveForm, setMoveForm] = useState({ type: 'RECEIVE', quantity: 1, notes: '' });

  const loadData = useCallback(async () => {
    const [ov, fc] = await Promise.all([
      apiFetch('/consumables'),
      apiFetch('/consumables/meal-forecast?days=7'),
    ]);
    setOverview(ov);
    setForecast(fc);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/consumables', {
      method: 'POST',
      body: JSON.stringify({
        ...itemForm,
        currentStock: Number(itemForm.currentStock),
        minThreshold: Number(itemForm.minThreshold),
        unitCost: Number(itemForm.unitCost),
        expiryDate: itemForm.expiryDate || undefined,
      }),
    });
    setCreateOpen(false);
    await loadData();
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    await apiFetch(`/consumables/${moveTarget.id}/movements`, {
      method: 'POST',
      body: JSON.stringify({ ...moveForm, quantity: Number(moveForm.quantity) }),
    });
    setMoveTarget(null);
    setMoveForm({ type: 'RECEIVE', quantity: 1, notes: '' });
    await loadData();
  };

  return (
    <AppShell
      title="Food, Beverage & Supplies Inventory"
      breadcrumb="Consumables & Forecasting"
      actions={
        <>
          <div className="text-xs text-muted-foreground">
            Connected to confirmed reservations to forecast 7-day meal demand and prevent food wastage.
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add Stock Item
          </Button>
        </>
      }
    >
      {/* Summary KPIs */}
      {overview?.summary && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Tracked Items</div><div className="mt-1 text-xl font-semibold">{overview.summary.totalItems}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Inventory Valuation</div><div className="mt-1 text-xl font-semibold text-primary">{formatLkr(overview.summary.totalInventoryValue)}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Low Stock Alerts</div><div className="mt-1 text-xl font-semibold text-amber-700">{overview.summary.lowStockCount}</div></CardContent></Card>
          <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Expiring Within 7 Days</div><div className="mt-1 text-xl font-semibold text-destructive">{overview.summary.expiringSoonCount}</div></CardContent></Card>
        </div>
      )}

      {/* 7-Day Meal Demand Forecast */}
      {forecast && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Utensils className="h-4 w-4 text-primary" />
              7-Day Reservation-Linked Meal Demand Forecast
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="flex flex-wrap gap-4 text-sm">
              <span>Breakfast Covers: <strong className="text-primary">{forecast.totals.breakfastCovers}</strong></span>
              <span>Lunch Covers: <strong className="text-primary">{forecast.totals.lunchCovers}</strong></span>
              <span>Dinner Covers: <strong className="text-primary">{forecast.totals.dinnerCovers}</strong></span>
            </div>
            <div className="grid gap-2 grid-cols-2 sm:grid-cols-4 lg:grid-cols-7">
              {forecast.dailyForecast.map((d: any) => (
                <div key={d.date} className="rounded border border-border p-2 text-center">
                  <div className="font-semibold">{d.date.slice(5)}</div>
                  <div className="text-[11px] text-muted-foreground">
                    B:{d.breakfastCovers} · L:{d.lunchCovers} · D:{d.dinnerCovers}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Stock Table */}
      <Card>
        <CardHeader><CardTitle>Stock Ledger &amp; Reorder Recommendations</CardTitle></CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
              <tr>
                <th className="py-2 pr-3">Item</th>
                <th className="py-2 pr-3">Category</th>
                <th className="py-2 pr-3">Stock / Min</th>
                <th className="py-2 pr-3">Expiry</th>
                <th className="py-2 pr-3 text-right">Value</th>
                <th className="py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(overview?.items || []).map((item: any) => (
                <tr key={item.id}>
                  <td className="py-2.5 pr-3 font-medium">
                    <div>{item.name}</div>
                    {item.suggestedReorderQty > 0 && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-400">
                        Suggested Reorder: +{item.suggestedReorderQty} {item.unit}
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 pr-3"><Badge variant="secondary">{item.category}</Badge></td>
                  <td className="py-2.5 pr-3">
                    <span className={item.isLowStock ? 'font-semibold text-destructive' : 'font-medium'}>
                      {Number(item.currentStock)} {item.unit}
                    </span>{' '}
                    <span className="text-muted-foreground">/ min {Number(item.minThreshold)}</span>
                  </td>
                  <td className="py-2.5 pr-3">
                    {item.expiryDate ? (
                      <span className={item.isExpiringSoon ? 'font-semibold text-destructive inline-flex items-center gap-1' : ''}>
                        {item.isExpiringSoon && <AlertTriangle className="h-3 w-3" />}
                        {item.expiryDate.slice(0, 10)}
                      </span>
                    ) : '—'}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-semibold">{formatLkr(item.stockValue)}</td>
                  <td className="py-2.5 text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="outline" onClick={() => { setMoveTarget(item); setMoveForm({ type: 'RECEIVE', quantity: 1, notes: '' }); }}>
                        <ArrowDownToLine className="h-3 w-3" /> In
                      </Button>
                      <Button size="sm" variant="outline" onClick={() => { setMoveTarget(item); setMoveForm({ type: 'CONSUME', quantity: 1, notes: '' }); }}>
                        <ArrowUpFromLine className="h-3 w-3" /> Out
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Add Consumable Inventory Item">
        <form onSubmit={handleCreateItem} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Item Name *</label>
            <Input required value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Category</label>
              <Select value={itemForm.category} onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}>
                <option value="FOOD">Food</option>
                <option value="BEVERAGE">Beverage</option>
                <option value="HOUSEKEEPING">Housekeeping</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Unit (kg, liters, trays)</label>
              <Input required value={itemForm.unit} onChange={(e) => setItemForm({ ...itemForm, unit: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Opening Stock</label>
              <Input type="number" step="0.1" value={itemForm.currentStock} onChange={(e) => setItemForm({ ...itemForm, currentStock: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Min Threshold</label>
              <Input type="number" step="0.1" value={itemForm.minThreshold} onChange={(e) => setItemForm({ ...itemForm, minThreshold: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Unit Cost (LKR)</label>
              <Input type="number" value={itemForm.unitCost} onChange={(e) => setItemForm({ ...itemForm, unitCost: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Expiry Date (Optional)</label>
              <Input type="date" value={itemForm.expiryDate} onChange={(e) => setItemForm({ ...itemForm, expiryDate: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Add Item</Button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(moveTarget)} onClose={() => setMoveTarget(null)} title={`Stock Movement — ${moveTarget?.name || ''}`}>
        <form onSubmit={handleMovement} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Movement Type</label>
              <Select value={moveForm.type} onChange={(e) => setMoveForm({ ...moveForm, type: e.target.value })}>
                <option value="RECEIVE">Receive Stock (+)</option>
                <option value="CONSUME">Kitchen / Ops Consumption (−)</option>
                <option value="WASTE">Log Food Waste / Spoilage (−)</option>
                <option value="ADJUST">Stock Count Adjustment (=)</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Quantity ({moveTarget?.unit})</label>
              <Input type="number" step="0.1" min={0.1} required value={moveForm.quantity} onChange={(e) => setMoveForm({ ...moveForm, quantity: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">Notes</label>
            <Input value={moveForm.notes} onChange={(e) => setMoveForm({ ...moveForm, notes: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setMoveTarget(null)}>Cancel</Button>
            <Button type="submit">Save Movement</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
