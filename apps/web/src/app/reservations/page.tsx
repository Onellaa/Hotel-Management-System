'use client';

import React, { useEffect, useState, useCallback } from 'react';
import {
  Plus,
  Download,
  CheckCircle,
  XCircle,
  LogIn,
  LogOut,
  Calculator,
  Clock,
} from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { exportToCsv, formatLkr } from '@/lib/utils';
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

export default function ReservationsPage() {
  const [reservations, setReservations] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [waitlist, setWaitlist] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'list' | 'waitlist'>('list');

  // Filters
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');

  // Create Modal State
  const [createOpen, setCreateOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [quote, setQuote] = useState<any>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const twoDaysIso = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  const [form, setForm] = useState({
    status: 'CONFIRMED',
    channel: 'DIRECT',
    mealPlanCode: 'BB',
    checkInDate: todayIso,
    checkOutDate: twoDaysIso,
    roomCategoryId: '',
    adults: 2,
    childrenUnder6: 0,
    children6To11: 0,
    discountPercent: 0,
    isComplimentary: false,
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    specialRequests: '',
  });

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<any>(null);
  const [cancelReason, setCancelReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (statusFilter) qs.set('status', statusFilter);
      if (channelFilter) qs.set('channel', channelFilter);

      const [resList, cats, wl] = await Promise.all([
        apiFetch(`/reservations?${qs.toString()}`),
        apiFetch('/rooms/categories'),
        apiFetch('/reservations/waitlist').catch(() => []),
      ]);
      setReservations(resList.items || []);
      setCategories(cats || []);
      setWaitlist(wl || []);
      if (cats?.length && !form.roomCategoryId) {
        setForm((f) => ({ ...f, roomCategoryId: cats[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, channelFilter, form.roomCategoryId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handlePreviewQuote = async () => {
    setFormError(null);
    setQuote(null);
    try {
      const q = await apiFetch('/rates/quote', {
        method: 'POST',
        body: JSON.stringify({
          roomCategoryId: form.roomCategoryId,
          checkInDate: form.checkInDate,
          checkOutDate: form.checkOutDate,
          adults: Number(form.adults),
          childrenUnder6: Number(form.childrenUnder6),
          children6To11: Number(form.children6To11),
          mealPlanCode: form.mealPlanCode,
          channel: form.channel,
        }),
      });
      setQuote(q);
    } catch (err: any) {
      setFormError(err?.message || 'Unable to calculate quotation.');
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      await apiFetch('/reservations', {
        method: 'POST',
        body: JSON.stringify({
          status: form.status,
          channel: form.channel,
          mealPlanCode: form.mealPlanCode,
          checkInDate: form.checkInDate,
          checkOutDate: form.checkOutDate,
          discountPercent: Number(form.discountPercent),
          isComplimentary: form.isComplimentary,
          specialRequests: form.specialRequests || undefined,
          guest: {
            firstName: form.firstName,
            lastName: form.lastName,
            email: form.email || undefined,
            phone: form.phone || undefined,
          },
          rooms: [
            {
              roomCategoryId: form.roomCategoryId,
              adults: Number(form.adults),
              childrenUnder6: Number(form.childrenUnder6),
              children6To11: Number(form.children6To11),
              mealPlanCode: form.mealPlanCode,
            },
          ],
        }),
      });
      setCreateOpen(false);
      setQuote(null);
      setForm((f) => ({ ...f, firstName: '', lastName: '', email: '', phone: '', specialRequests: '' }));
      await loadData();
    } catch (err: any) {
      setFormError(err?.message || 'Failed to create reservation.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmEnquiry = async (id: string) => {
    try {
      await apiFetch(`/reservations/${id}/confirm`, { method: 'POST' });
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Unable to confirm enquiry.');
    }
  };

  const handleOperationalStatus = async (id: string, operationalStatus: string) => {
    try {
      await apiFetch(`/reservations/${id}/operational-status`, {
        method: 'PATCH',
        body: JSON.stringify({ operationalStatus }),
      });
      await loadData();
    } catch (err: any) {
      alert(err?.message || 'Unable to update stay status.');
    }
  };

  const handleCancelSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    await apiFetch(`/reservations/${cancelTarget.id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason: cancelReason }),
    });
    setCancelTarget(null);
    setCancelReason('');
    await loadData();
  };

  const statusVariant = (s: string) => {
    if (s === 'CONFIRMED') return 'success';
    if (s === 'ENQUIRY') return 'gold';
    if (s === 'CANCELLED') return 'destructive';
    return 'secondary';
  };

  return (
    <AppShell
      title="Reservation Management"
      breadcrumb="R01 Reservations"
      actions={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={tab === 'list' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTab('list')}
            >
              Reservations ({reservations.length})
            </Button>
            <Button
              variant={tab === 'waitlist' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTab('waitlist')}
            >
              <Clock className="h-3.5 w-3.5" /> Waitlist ({waitlist.length})
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                exportToCsv(
                  'mud-and-leaf-reservations.csv',
                  reservations.map((r) => ({
                    code: r.reservationCode,
                    guest: `${r.guest?.firstName} ${r.guest?.lastName}`,
                    status: r.status,
                    stayStatus: r.operationalStatus,
                    channel: r.channel,
                    checkIn: r.checkInDate?.slice(0, 10),
                    checkOut: r.checkOutDate?.slice(0, 10),
                    nights: r.nights,
                    totalLkr: r.totalAmount,
                  })),
                )
              }
            >
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> New Reservation
            </Button>
          </div>
        </>
      }
    >
      {tab === 'list' ? (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <CardTitle>All Reservations &amp; Enquiries</CardTitle>
            <div className="flex flex-wrap items-center gap-3">
              <Input
                placeholder="Search code or guest..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-56"
              />
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="w-40"
              >
                <option value="">All Statuses</option>
                <option value="CONFIRMED">Confirmed</option>
                <option value="ENQUIRY">Enquiry</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
              </Select>
              <Select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                className="w-40"
              >
                <option value="">All Channels</option>
                <option value="DIRECT">Direct</option>
                <option value="BOOKING_COM">Booking.com</option>
                <option value="TRAVEL_AGENT">Travel Agent</option>
                <option value="HOTEL_WEBSITE">Website</option>
                <option value="WALK_IN">Walk-in</option>
              </Select>
            </div>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Loading reservations...</div>
            ) : reservations.length === 0 ? (
              <div className="py-10 text-center text-xs text-muted-foreground">
                No reservations match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                    <tr>
                      <th className="py-2.5 pr-3">Code</th>
                      <th className="py-2.5 pr-3">Guest</th>
                      <th className="py-2.5 pr-3">Dates &amp; Room</th>
                      <th className="py-2.5 pr-3">Channel / Plan</th>
                      <th className="py-2.5 pr-3">Status</th>
                      <th className="py-2.5 pr-3 text-right">Total (LKR)</th>
                      <th className="py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {reservations.map((r) => (
                      <tr key={r.id} className="hover:bg-muted/40">
                        <td className="py-3 pr-3 font-medium">
                          <div>{r.reservationCode}</div>
                          {r.requiresManagementReview && (
                            <Badge variant="warning" className="mt-1 text-[10px]">
                              Approval Pending
                            </Badge>
                          )}
                        </td>
                        <td className="py-3 pr-3">
                          <div className="font-medium">
                            {r.guest?.firstName} {r.guest?.lastName}
                          </div>
                          <div className="text-muted-foreground">{r.guest?.phone || r.guest?.email}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <div>
                            {r.checkInDate?.slice(0, 10)} → {r.checkOutDate?.slice(0, 10)} ({r.nights}n)
                          </div>
                          <div className="text-muted-foreground">
                            {r.rooms?.map((rm: any) => rm.roomCategory?.name).join(', ')} · {r.adults}A
                            {r.children6To11 > 0 ? ` + ${r.children6To11}C(6-11)` : ''}
                            {r.childrenUnder6 > 0 ? ` + ${r.childrenUnder6}C(<6)` : ''}
                          </div>
                        </td>
                        <td className="py-3 pr-3">
                          <div>{r.channel.replace('_', ' ')}</div>
                          <div className="text-muted-foreground">{r.mealPlanCode}</div>
                        </td>
                        <td className="py-3 pr-3 space-y-1">
                          <Badge variant={statusVariant(r.status) as any}>{r.status}</Badge>
                          <div className="text-[10px] text-muted-foreground">
                            Stay: {r.operationalStatus.replace('_', ' ')}
                          </div>
                        </td>
                        <td className="py-3 pr-3 text-right font-semibold">
                          <div>{formatLkr(r.totalAmount)}</div>
                          {r.folio && Number(r.folio.balanceDue) > 0 && (
                            <div className="text-[10px] font-normal text-amber-700 dark:text-amber-400">
                              Bal: {formatLkr(r.folio.balanceDue)}
                            </div>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          <div className="flex justify-end gap-1">
                            {r.status === 'ENQUIRY' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleConfirmEnquiry(r.id)}
                                title="Confirm Enquiry"
                              >
                                <CheckCircle className="h-3.5 w-3.5" /> Confirm
                              </Button>
                            )}
                            {r.status === 'CONFIRMED' && r.operationalStatus === 'PRE_ARRIVAL' && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOperationalStatus(r.id, 'CHECKED_IN')}
                              >
                                <LogIn className="h-3.5 w-3.5" /> Check In
                              </Button>
                            )}
                            {r.status === 'CONFIRMED' && r.operationalStatus === 'CHECKED_IN' && (
                              <Button
                                size="sm"
                                variant="gold"
                                onClick={() => handleOperationalStatus(r.id, 'CHECKED_OUT')}
                              >
                                <LogOut className="h-3.5 w-3.5" /> Check Out
                              </Button>
                            )}
                            {r.status !== 'CANCELLED' && r.status !== 'COMPLETED' && (
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setCancelTarget(r)}
                                className="text-destructive"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle>Reservation Waitlist</CardTitle>
          </CardHeader>
          <CardContent>
            {waitlist.length === 0 ? (
              <p className="py-8 text-center text-xs text-muted-foreground">
                No guests currently on the waitlist.
              </p>
            ) : (
              <div className="divide-y divide-border text-xs">
                {waitlist.map((w) => (
                  <div key={w.id} className="flex items-center justify-between py-3">
                    <div>
                      <div className="font-semibold">{w.guestName}</div>
                      <div className="text-muted-foreground">
                        {w.roomCategory?.name} · {w.checkInDate?.slice(0, 10)} → {w.checkOutDate?.slice(0, 10)}
                      </div>
                    </div>
                    <Badge variant={w.status === 'NOTIFIED' ? 'success' : 'gold'}>{w.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Create Reservation Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="New Reservation / Enquiry"
        description="Calculates night-by-night rates automatically and prevents overbooking."
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleCreate} className="space-y-4 text-xs">
          {formError && (
            <div className="rounded-md border border-destructive/30 bg-destructive/10 p-2.5 text-destructive">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium">Booking Type</label>
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="CONFIRMED">Confirmed Booking</option>
                <option value="ENQUIRY">Enquiry (No Inventory Lock)</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Channel</label>
              <Select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                <option value="DIRECT">Direct</option>
                <option value="BOOKING_COM">Booking.com</option>
                <option value="TRAVEL_AGENT">Travel Agent</option>
                <option value="HOTEL_WEBSITE">Hotel Website</option>
                <option value="WALK_IN">Walk-in</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block font-medium">Meal Plan</label>
              <Select value={form.mealPlanCode} onChange={(e) => setForm({ ...form, mealPlanCode: e.target.value })}>
                <option value="BB">Bed &amp; Breakfast (BB)</option>
                <option value="HB">Half Board (HB)</option>
                <option value="FB">Full Board (FB)</option>
                <option value="RO">Room Only (RO)</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium">Check-in Date</label>
              <Input
                type="date"
                required
                value={form.checkInDate}
                onChange={(e) => setForm({ ...form, checkInDate: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Check-out Date</label>
              <Input
                type="date"
                required
                value={form.checkOutDate}
                onChange={(e) => setForm({ ...form, checkOutDate: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Room Category</label>
              <Select
                value={form.roomCategoryId}
                onChange={(e) => setForm({ ...form, roomCategoryId: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="mb-1 block font-medium">Adults (12+)</label>
              <Input
                type="number"
                min={1}
                max={6}
                value={form.adults}
                onChange={(e) => setForm({ ...form, adults: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Children 6–11 (50%)</label>
              <Input
                type="number"
                min={0}
                max={4}
                value={form.children6To11}
                onChange={(e) => setForm({ ...form, children6To11: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Children &lt;6 (Free)</label>
              <Input
                type="number"
                min={0}
                max={4}
                value={form.childrenUnder6}
                onChange={(e) => setForm({ ...form, childrenUnder6: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Discount %</label>
              <Input
                type="number"
                min={0}
                max={100}
                value={form.discountPercent}
                onChange={(e) => setForm({ ...form, discountPercent: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t border-border pt-3">
            <div>
              <label className="mb-1 block font-medium">Guest First Name *</label>
              <Input
                required
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                placeholder="e.g. Amaya"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Guest Last Name *</label>
              <Input
                required
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                placeholder="e.g. Wickramasinghe"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Email</label>
              <Input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Phone</label>
              <Input
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          {/* Live Quotation Box */}
          <div className="rounded-md border border-border bg-muted/40 p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Live Pricing Engine Quotation</span>
              <Button type="button" size="sm" variant="secondary" onClick={handlePreviewQuote}>
                <Calculator className="h-3.5 w-3.5" /> Calculate Price
              </Button>
            </div>
            {quote && (
              <div className="space-y-1.5 pt-1">
                <div className="flex justify-between">
                  <span>{quote.categoryName} · {quote.nights} night(s) · {quote.mealPlanCode}</span>
                  <span className="font-semibold text-primary">{formatLkr(quote.lineTotal)}</span>
                </div>
                <div className="text-[11px] text-muted-foreground space-y-0.5 max-h-28 overflow-y-auto">
                  {quote.nightlyBreakdown.map((n: any) => (
                    <div key={n.stayDate} className="flex justify-between">
                      <span>{n.stayDate}: {n.breakdownNotes}</span>
                      <span>{formatLkr(n.totalNightRate)}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Saving...' : 'Save Reservation'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Cancel Confirmation Modal */}
      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title={`Cancel Reservation ${cancelTarget?.reservationCode || ''}`}
        description="Cancelling restores room inventory immediately and notifies matching waitlisted guests."
      >
        <form onSubmit={handleCancelSubmit} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-medium">Cancellation Reason *</label>
            <Input
              required
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="e.g. Guest rescheduled travel dates"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setCancelTarget(null)}>
              Keep Booking
            </Button>
            <Button type="submit" variant="destructive">
              Confirm Cancellation
            </Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
