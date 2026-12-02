'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Utensils, Plus, CheckCircle, RefreshCw } from 'lucide-react';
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

export default function GuestServicesPage() {
  const [requests, setRequests] = useState<any[]>([]);
  const [menu, setMenu] = useState<any[]>([]);
  const [mealCounts, setMealCounts] = useState<any>(null);
  const [reservations, setReservations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [reqOpen, setReqOpen] = useState(false);

  const [reqForm, setReqForm] = useState({
    reservationId: '',
    category: 'ROOM_SERVICE',
    description: '',
    chargeAmount: 0,
    postToFolio: true,
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [reqs, m, mc, res] = await Promise.all([
        apiFetch('/services/requests'),
        apiFetch('/services/menu'),
        apiFetch('/services/meal-counts'),
        apiFetch('/reservations?status=CONFIRMED&limit=50'),
      ]);
      setRequests(reqs);
      setMenu(m);
      setMealCounts(mc);
      const items = res?.items || [];
      setReservations(items);
      if (items.length && !reqForm.reservationId) {
        setReqForm((f) => ({ ...f, reservationId: items[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [reqForm.reservationId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/services/requests', {
      method: 'POST',
      body: JSON.stringify({
        ...reqForm,
        chargeAmount: Number(reqForm.chargeAmount) > 0 ? Number(reqForm.chargeAmount) : undefined,
      }),
    });
    setReqOpen(false);
    setReqForm((f) => ({ ...f, description: '', chargeAmount: 0 }));
    await loadAll();
  };

  const handleCompleteRequest = async (id: string) => {
    await apiFetch(`/services/requests/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status: 'COMPLETED' }),
    });
    await loadAll();
  };

  return (
    <AppShell
      title="Guest Services & Kitchen Operations"
      breadcrumb="O02 Services & Kitchen"
      actions={
        <>
          <div className="text-xs text-muted-foreground">
            Chargeable guest requests automatically post to the guest&apos;s folio.
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadAll} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button size="sm" onClick={() => setReqOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> Log Guest Request
            </Button>
          </div>
        </>
      }
    >
      {/* Live Kitchen Meal Count Report */}
      {mealCounts && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Utensils className="h-4 w-4 text-primary" />
              Kitchen Daily Meal Count Report ({mealCounts.date})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              {(['breakfast', 'lunch', 'dinner'] as const).map((meal) => (
                <div key={meal} className="rounded-lg border border-border bg-muted/30 p-3.5">
                  <div className="uppercase tracking-wider text-[11px] font-semibold text-muted-foreground">
                    {meal}
                  </div>
                  <div className="mt-1 text-lg font-semibold text-primary">
                    {mealCounts.totals[meal].adults} Adults
                  </div>
                  <div className="text-muted-foreground">
                    {mealCounts.totals[meal].children6To11} Child (6–11) · {mealCounts.totals[meal].childrenUnder6} Child (&lt;6)
                  </div>
                </div>
              ))}
            </div>
            {mealCounts.dietaryAlerts?.length > 0 && (
              <div className="rounded-md border border-accent/40 bg-accent/10 p-3 text-xs space-y-1">
                <div className="font-semibold">Dietary Alerts for Kitchen</div>
                {mealCounts.dietaryAlerts.map((d: any) => (
                  <div key={d.reservationCode}>
                    <strong>Room {d.room}</strong> ({d.guestName}): {d.notes}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Service Requests & Digital Menu */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Active Guest Service Requests ({requests.length})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {requests.length === 0 ? (
              <p className="py-6 text-center text-muted-foreground">No guest service requests logged.</p>
            ) : (
              requests.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-md border border-border p-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <Badge variant="secondary">{r.category}</Badge>
                      <span className="font-semibold">
                        {r.reservation?.guest?.firstName} {r.reservation?.guest?.lastName} ({r.reservation?.reservationCode})
                      </span>
                    </div>
                    <p className="mt-1 text-muted-foreground">{r.description}</p>
                    {r.chargeAmount && (
                      <div className="mt-0.5 font-medium text-primary">
                        Charge: {formatLkr(r.chargeAmount)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={r.status === 'COMPLETED' ? 'success' : 'gold'}>{r.status}</Badge>
                    {r.status !== 'COMPLETED' && (
                      <Button size="sm" variant="outline" onClick={() => handleCompleteRequest(r.id)}>
                        <CheckCircle className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Digital Menu &amp; Service Catalogue ({menu.length})</CardTitle>
          </CardHeader>
          <CardContent className="divide-y divide-border text-xs">
            {menu.map((item) => (
              <div key={item.id} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="font-medium">{item.name}</div>
                  <div className="text-muted-foreground">{item.category}</div>
                </div>
                <div className="font-semibold text-primary">{formatLkr(item.price)}</div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Modal open={reqOpen} onClose={() => setReqOpen(false)} title="Log Guest Service Request">
        <form onSubmit={handleCreateRequest} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Confirmed Reservation</label>
            <Select value={reqForm.reservationId} onChange={(e) => setReqForm({ ...reqForm, reservationId: e.target.value })}>
              {reservations.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.reservationCode} — {r.guest?.firstName} {r.guest?.lastName}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Service Category</label>
            <Select value={reqForm.category} onChange={(e) => setReqForm({ ...reqForm, category: e.target.value })}>
              <option value="ROOM_SERVICE">Room Service / F&amp;B</option>
              <option value="TOWELS">Extra Towels / Amenities</option>
              <option value="CLEANING">Housekeeping Request</option>
              <option value="LAUNDRY">Laundry</option>
              <option value="TRANSPORT">Transportation</option>
              <option value="MAINTENANCE">Maintenance Complaint</option>
            </Select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Details *</label>
            <Input required value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} placeholder="Describe guest request" />
          </div>
          <div className="grid grid-cols-2 gap-3 items-center">
            <div>
              <label className="mb-1 block font-medium">Charge Amount (LKR, optional)</label>
              <Input type="number" min={0} value={reqForm.chargeAmount} onChange={(e) => setReqForm({ ...reqForm, chargeAmount: Number(e.target.value) })} />
            </div>
            <label className="flex items-center gap-2 pt-4">
              <input type="checkbox" checked={reqForm.postToFolio} onChange={(e) => setReqForm({ ...reqForm, postToFolio: e.target.checked })} />
              <span>Auto-post charge to Guest Folio</span>
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setReqOpen(false)}>Cancel</Button>
            <Button type="submit">Create Request</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
