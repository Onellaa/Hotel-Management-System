'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Clock, Wrench, Unlock, RefreshCw, BedDouble } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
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

export default function InventoryPage() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const next10Iso = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);

  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(next10Iso);
  const [matrix, setMatrix] = useState<any>(null);
  const [physicalRooms, setPhysicalRooms] = useState<any[]>([]);
  const [holds, setHolds] = useState<any[]>([]);
  const [oosBlocks, setOosBlocks] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const [holdOpen, setHoldOpen] = useState(false);
  const [oosOpen, setOosOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [holdForm, setHoldForm] = useState({
    roomCategoryId: '',
    quantity: 1,
    checkInDate: todayIso,
    checkOutDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    durationHours: 24,
    guestName: '',
    guestPhone: '',
  });

  const [oosForm, setOosForm] = useState({
    physicalRoomId: '',
    startDate: todayIso,
    endDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10),
    reason: '',
  });

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [m, rooms, h, oos] = await Promise.all([
        apiFetch(`/rooms/availability?startDate=${startDate}&endDate=${endDate}`),
        apiFetch('/rooms/physical'),
        apiFetch('/rooms/holds'),
        apiFetch('/rooms/out-of-service'),
      ]);
      setMatrix(m);
      setPhysicalRooms(rooms);
      setHolds(h);
      setOosBlocks(oos);
      if (m?.categories?.length && !holdForm.roomCategoryId) {
        setHoldForm((f) => ({ ...f, roomCategoryId: m.categories[0].roomCategoryId }));
      }
      if (rooms?.length && !oosForm.physicalRoomId) {
        setOosForm((f) => ({ ...f, physicalRoomId: rooms[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [startDate, endDate, holdForm.roomCategoryId, oosForm.physicalRoomId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleCreateHold = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/rooms/holds', {
        method: 'POST',
        body: JSON.stringify({
          ...holdForm,
          quantity: Number(holdForm.quantity),
          durationHours: Number(holdForm.durationHours),
        }),
      });
      setHoldOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to place hold.');
    }
  };

  const handleReleaseHold = async (id: string) => {
    await apiFetch(`/rooms/holds/${id}/release`, { method: 'POST' });
    await loadAll();
  };

  const handleCreateOos = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/rooms/out-of-service', {
        method: 'POST',
        body: JSON.stringify(oosForm),
      });
      setOosOpen(false);
      await loadAll();
    } catch (err: any) {
      setError(err?.message || 'Unable to create out-of-service block.');
    }
  };

  const handleRequestRestore = async (id: string) => {
    await apiFetch(`/rooms/out-of-service/${id}/request-restore`, {
      method: 'POST',
      body: JSON.stringify({ notes: 'Maintenance completed — requesting management approval to restore room.' }),
    });
    await loadAll();
  };

  return (
    <AppShell
      title="Room Inventory & Holds"
      breadcrumb="R02 Inventory"
      actions={
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="w-40" />
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="w-40" />
            <Button variant="outline" size="sm" onClick={loadAll}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => setOosOpen(true)}>
              <Wrench className="h-4 w-4" /> Block Maintenance
            </Button>
            <Button size="sm" onClick={() => setHoldOpen(true)}>
              <Clock className="h-4 w-4" /> Place 24h Hold
            </Button>
          </div>
        </>
      }
    >
      {/* Daily Availability Matrix */}
      <Card interactive>
        <CardHeader>
          <CardTitle>Real-Time Availability Matrix</CardTitle>
          <p className="text-xs text-muted-foreground">
            Available = Physical Rooms − Confirmed/Completed Bookings − Active Unexpired Holds − Out-of-Service Blocks
          </p>
        </CardHeader>
        <CardContent>
          {matrix?.categories?.length ? (
            <div className="overflow-x-auto pb-2">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-xs text-muted-foreground">
                  <tr>
                    <th className="py-3 pr-6 text-left font-semibold">Room Category</th>
                    {matrix.categories[0].nights.map((n: any) => (
                      <th key={n.date} className="px-2 py-3 text-center font-medium">
                        {n.date.slice(5)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {matrix.categories.map((cat: any) => (
                    <tr key={cat.roomCategoryId}>
                      <td className="py-4 pr-6 font-serif text-base font-semibold whitespace-nowrap">{cat.name}</td>
                      {cat.nights.map((n: any) => (
                        <td key={n.date} className="px-1.5 py-3 text-center">
                          <div
                            className={`rounded-xl px-3 py-2 text-sm font-semibold shadow-sm transition-transform hover:-translate-y-0.5 ${
                              n.availableRooms === 0
                                ? 'bg-destructive/15 text-destructive border border-destructive/20'
                                : n.availableRooms === 1
                                  ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-500/25'
                                  : 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/25'
                            }`}
                            title={`Physical: ${n.physicalRooms}, Booked: ${n.bookedRooms}, Holds: ${n.activeHolds}, OOS: ${n.outOfServiceRooms}`}
                          >
                            {n.availableRooms}/{n.physicalRooms}
                          </div>
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="py-10 text-center text-sm text-muted-foreground">Loading availability matrix...</div>
          )}
        </CardContent>
      </Card>

      {/* 3D Isometric Physical Rooms */}
      <section className="space-y-4">
        <h2 className="font-serif text-xl font-semibold">Physical Suites &amp; Rooms ({physicalRooms.length})</h2>
        <div className="perspective-stage grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {physicalRooms.map((r) => (
            <div key={r.id} className="iso-room-tile surface-3d rounded-2xl p-6 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <BedDouble className="h-6 w-6" />
                </div>
                <div>
                  <div className="font-serif text-xl font-semibold">Room {r.roomNumber}</div>
                  <div className="text-sm text-muted-foreground">
                    {r.roomCategory?.name} · {r.floor || 'Main Wing'}
                  </div>
                </div>
              </div>
              <Badge
                variant={
                  r.housekeepingStatus === 'READY_FOR_CHECKIN'
                    ? 'success'
                    : r.housekeepingStatus === 'UNDER_MAINTENANCE'
                      ? 'destructive'
                      : 'warning'
                }
              >
                {r.housekeepingStatus.replace(/_/g, ' ')}
              </Badge>
            </div>
          ))}
        </div>
      </section>

      {/* Active Holds & Out-of-Service Blocks */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card interactive>
          <CardHeader>
            <CardTitle>Temporary Room Holds (Max 24h Auto-Expiry)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {holds.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">No room holds recorded.</p>
            ) : (
              holds.map((h) => (
                <div key={h.id} className="flex items-center justify-between rounded-xl border border-border/70 bg-background/50 p-4">
                  <div>
                    <div className="font-semibold">
                      {h.quantity}× {h.roomCategory?.name} · {h.guestName || 'Guest'}
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {h.checkInDate?.slice(0, 10)} → {h.checkOutDate?.slice(0, 10)} · Expires{' '}
                      {new Date(h.expiresAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={h.status === 'ACTIVE' ? 'gold' : 'outline'}>{h.status}</Badge>
                    {h.status === 'ACTIVE' && (
                      <Button size="sm" variant="ghost" onClick={() => handleReleaseHold(h.id)}>
                        <Unlock className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card interactive>
          <CardHeader>
            <CardTitle>Out-of-Service Maintenance Blocks</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {oosBlocks.length === 0 ? (
              <p className="py-8 text-center text-muted-foreground">All rooms are currently in active service.</p>
            ) : (
              oosBlocks.map((b) => (
                <div key={b.id} className="flex items-center justify-between rounded-xl border border-border/70 bg-background/50 p-4">
                  <div>
                    <div className="font-semibold">
                      Room {b.physicalRoom?.roomNumber} ({b.physicalRoom?.roomCategory?.name})
                    </div>
                    <div className="text-xs text-muted-foreground mt-1">
                      {b.startDate?.slice(0, 10)} → {b.endDate?.slice(0, 10)} · {b.reason}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={b.status === 'RESTORED' ? 'success' : 'destructive'}>
                      {b.status.replace('_', ' ')}
                    </Badge>
                    {b.status === 'ACTIVE' && (
                      <Button size="sm" variant="outline" onClick={() => handleRequestRestore(b.id)}>
                        Request Restore
                      </Button>
                    )}
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Hold Modal */}
      <Modal open={holdOpen} onClose={() => setHoldOpen(false)} title="Place Temporary Room Hold">
        <form onSubmit={handleCreateHold} className="space-y-4 text-sm">
          {error && <div className="rounded-xl bg-destructive/10 p-3 text-destructive">{error}</div>}
          <div className="space-y-1.5">
            <label className="block font-medium">Room Category</label>
            <Select
              value={holdForm.roomCategoryId}
              onChange={(e) => setHoldForm({ ...holdForm, roomCategoryId: e.target.value })}
            >
              {matrix?.categories?.map((c: any) => (
                <option key={c.roomCategoryId} value={c.roomCategoryId}>
                  {c.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-medium">Check-in</label>
              <Input type="date" required value={holdForm.checkInDate} onChange={(e) => setHoldForm({ ...holdForm, checkInDate: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="block font-medium">Check-out</label>
              <Input type="date" required value={holdForm.checkOutDate} onChange={(e) => setHoldForm({ ...holdForm, checkOutDate: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-medium">Rooms to Hold</label>
              <Input type="number" min={1} max={10} value={holdForm.quantity} onChange={(e) => setHoldForm({ ...holdForm, quantity: Number(e.target.value) })} />
            </div>
            <div className="space-y-1.5">
              <label className="block font-medium">Duration (Max 24h)</label>
              <Input type="number" min={1} max={24} value={holdForm.durationHours} onChange={(e) => setHoldForm({ ...holdForm, durationHours: Number(e.target.value) })} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-medium">Guest Name</label>
              <Input value={holdForm.guestName} onChange={(e) => setHoldForm({ ...holdForm, guestName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="block font-medium">Guest Phone</label>
              <Input value={holdForm.guestPhone} onChange={(e) => setHoldForm({ ...holdForm, guestPhone: e.target.value })} />
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <Button type="button" variant="outline" onClick={() => setHoldOpen(false)}>Cancel</Button>
            <Button type="submit">Place Hold</Button>
          </div>
        </form>
      </Modal>

      {/* OOS Modal */}
      <Modal open={oosOpen} onClose={() => setOosOpen(false)} title="Block Room Out-of-Service">
        <form onSubmit={handleCreateOos} className="space-y-4 text-sm">
          {error && <div className="rounded-xl bg-destructive/10 p-3 text-destructive">{error}</div>}
          <div className="space-y-1.5">
            <label className="block font-medium">Physical Room</label>
            <Select
              value={oosForm.physicalRoomId}
              onChange={(e) => setOosForm({ ...oosForm, physicalRoomId: e.target.value })}
            >
              {physicalRooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Room {r.roomNumber} ({r.roomCategory?.name})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-medium">Start Date</label>
              <Input type="date" required value={oosForm.startDate} onChange={(e) => setOosForm({ ...oosForm, startDate: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="block font-medium">End Date</label>
              <Input type="date" required value={oosForm.endDate} onChange={(e) => setOosForm({ ...oosForm, endDate: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block font-medium">Maintenance Reason *</label>
            <Input required value={oosForm.reason} onChange={(e) => setOosForm({ ...oosForm, reason: e.target.value })} placeholder="e.g. Air conditioning compressor servicing" />
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <Button type="button" variant="outline" onClick={() => setOosOpen(false)}>Cancel</Button>
            <Button type="submit" variant="destructive">Block Room</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
