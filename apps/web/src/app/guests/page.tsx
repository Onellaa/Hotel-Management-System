'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { UserPlus, Star, MessageSquarePlus, AlertTriangle } from 'lucide-react';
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

export default function GuestsPage() {
  const [guests, setGuests] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [vipOnly, setVipOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedGuest, setSelectedGuest] = useState<any>(null);
  const [feedbackForm, setFeedbackForm] = useState({ type: 'FEEDBACK', rating: 5, comment: '' });

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    nationality: '',
    idType: 'Passport',
    idNumber: '',
    dietaryNotes: '',
    preferences: '',
    isVip: false,
  });

  const loadGuests = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search) qs.set('search', search);
      if (vipOnly) qs.set('vipOnly', 'true');
      const list = await apiFetch(`/guests?${qs.toString()}`);
      setGuests(list);
    } finally {
      setLoading(false);
    }
  }, [search, vipOnly]);

  useEffect(() => {
    loadGuests();
  }, [loadGuests]);

  const openGuestProfile = async (id: string) => {
    const detail = await apiFetch(`/guests/${id}`);
    setSelectedGuest(detail);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/guests', { method: 'POST', body: JSON.stringify(form) });
    setCreateOpen(false);
    setForm({
      firstName: '',
      lastName: '',
      email: '',
      phone: '',
      nationality: '',
      idType: 'Passport',
      idNumber: '',
      dietaryNotes: '',
      preferences: '',
      isVip: false,
    });
    await loadGuests();
  };

  const handleAddFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGuest) return;
    await apiFetch(`/guests/${selectedGuest.id}/feedback`, {
      method: 'POST',
      body: JSON.stringify({
        type: feedbackForm.type,
        rating: Number(feedbackForm.rating),
        comment: feedbackForm.comment,
      }),
    });
    setFeedbackForm({ type: 'FEEDBACK', rating: 5, comment: '' });
    await openGuestProfile(selectedGuest.id);
    await loadGuests();
  };

  return (
    <AppShell
      title="Guest Relationship Management"
      breadcrumb="G01 Guest CRM"
      actions={
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              placeholder="Search guest name, email, phone..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-60 text-xs"
            />
            <Button
              variant={vipOnly ? 'gold' : 'outline'}
              size="sm"
              onClick={() => setVipOnly(!vipOnly)}
            >
              <Star className="h-3.5 w-3.5" /> VIP Only
            </Button>
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <UserPlus className="h-3.5 w-3.5" /> Add Guest Profile
          </Button>
        </>
      }
    >
      <Card>
        <CardHeader>
          <CardTitle>Guest Directory ({guests.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {loading ? (
            <p className="py-8 text-center text-xs text-muted-foreground">Loading guest profiles...</p>
          ) : guests.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">No guest profiles found.</p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">Guest</th>
                  <th className="py-2 pr-3">Contact &amp; Nationality</th>
                  <th className="py-2 pr-3">Segment</th>
                  <th className="py-2 pr-3">Dietary / Preferences</th>
                  <th className="py-2 pr-3 text-right">Stays / Spend</th>
                  <th className="py-2 text-right">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {guests.map((g) => (
                  <tr key={g.id} className="hover:bg-muted/40">
                    <td className="py-3 pr-3 font-medium">
                      <div className="flex items-center gap-1.5">
                        <span>{g.firstName} {g.lastName}</span>
                        {g.hasDuplicate && (
                          <span title="Potential duplicate profile detected">
                            <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-muted-foreground">
                      <div>{g.email || '—'} · {g.phone || '—'}</div>
                      <div className="text-[11px]">{g.nationality || 'Unspecified'}</div>
                    </td>
                    <td className="py-3 pr-3 space-x-1">
                      <Badge variant={g.isVip ? 'gold' : g.isReturning ? 'success' : 'outline'}>
                        {g.loyaltyTier}
                      </Badge>
                      {g.avgRating && <Badge variant="secondary">★ {g.avgRating}</Badge>}
                    </td>
                    <td className="py-3 pr-3 max-w-xs truncate text-muted-foreground">
                      {g.dietaryNotes || g.preferences || '—'}
                    </td>
                    <td className="py-3 pr-3 text-right">
                      <div className="font-semibold">{formatLkr(g.totalSpend)}</div>
                      <div className="text-[11px] text-muted-foreground">{g.totalStays} stay(s)</div>
                    </td>
                    <td className="py-3 text-right">
                      <Button size="sm" variant="outline" onClick={() => openGuestProfile(g.id)}>
                        View History
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Create Guest Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Guest Profile">
        <form onSubmit={handleCreate} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">First Name *</label>
              <Input required value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Last Name *</label>
              <Input required value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Email</label>
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Phone</label>
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Nationality</label>
              <Input value={form.nationality} onChange={(e) => setForm({ ...form, nationality: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">ID / Passport Number</label>
              <Input value={form.idNumber} onChange={(e) => setForm({ ...form, idNumber: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">Dietary Requirements</label>
            <Input value={form.dietaryNotes} onChange={(e) => setForm({ ...form, dietaryNotes: e.target.value })} placeholder="e.g. Vegetarian, nut allergy" />
          </div>
          <div>
            <label className="mb-1 block font-medium">Room &amp; Stay Preferences</label>
            <Input value={form.preferences} onChange={(e) => setForm({ ...form, preferences: e.target.value })} placeholder="e.g. High floor, extra pillows" />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.isVip} onChange={(e) => setForm({ ...form, isVip: e.target.checked })} />
            <span>Mark as VIP Guest</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Guest</Button>
          </div>
        </form>
      </Modal>

      {/* Guest Detail & Feedback Modal */}
      <Modal
        open={Boolean(selectedGuest)}
        onClose={() => setSelectedGuest(null)}
        title={selectedGuest ? `${selectedGuest.firstName} ${selectedGuest.lastName}` : ''}
        description="Stay history, dietary preferences, and guest feedback log."
        maxWidth="max-w-2xl"
      >
        {selectedGuest && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-md border border-border bg-muted/30 p-3">
              <div><span className="text-muted-foreground">Email:</span> {selectedGuest.email || '—'}</div>
              <div><span className="text-muted-foreground">Phone:</span> {selectedGuest.phone || '—'}</div>
              <div><span className="text-muted-foreground">Dietary:</span> {selectedGuest.dietaryNotes || 'None noted'}</div>
              <div><span className="text-muted-foreground">Preferences:</span> {selectedGuest.preferences || 'None noted'}</div>
            </div>

            <div>
              <h4 className="mb-2 font-semibold">Reservation History ({selectedGuest.reservations?.length || 0})</h4>
              <div className="divide-y divide-border rounded-md border border-border">
                {selectedGuest.reservations?.map((r: any) => (
                  <div key={r.id} className="flex items-center justify-between p-2.5">
                    <div>
                      <div className="font-medium">{r.reservationCode} · {r.status}</div>
                      <div className="text-muted-foreground">
                        {r.checkInDate?.slice(0, 10)} → {r.checkOutDate?.slice(0, 10)} ({r.nights}n)
                      </div>
                    </div>
                    <div className="font-semibold">{formatLkr(r.totalAmount)}</div>
                  </div>
                ))}
              </div>
            </div>

            <form onSubmit={handleAddFeedback} className="space-y-2 border-t border-border pt-3">
              <div className="font-semibold flex items-center gap-1.5">
                <MessageSquarePlus className="h-3.5 w-3.5 text-primary" /> Record Feedback or Complaint
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Select value={feedbackForm.type} onChange={(e) => setFeedbackForm({ ...feedbackForm, type: e.target.value })}>
                  <option value="FEEDBACK">General Feedback</option>
                  <option value="COMPLIMENT">Compliment</option>
                  <option value="COMPLAINT">Complaint (Alerts Staff)</option>
                </Select>
                <Input
                  type="number"
                  min={1}
                  max={5}
                  value={feedbackForm.rating}
                  onChange={(e) => setFeedbackForm({ ...feedbackForm, rating: Number(e.target.value) })}
                  placeholder="Rating 1-5"
                />
              </div>
              <Input
                required
                value={feedbackForm.comment}
                onChange={(e) => setFeedbackForm({ ...feedbackForm, comment: e.target.value })}
                placeholder="Enter guest comment..."
              />
              <Button type="submit" size="sm">Log Feedback</Button>
            </form>

            {selectedGuest.feedbacks?.length > 0 && (
              <div className="space-y-1.5">
                {selectedGuest.feedbacks.map((fb: any) => (
                  <div key={fb.id} className="rounded border border-border p-2.5">
                    <div className="flex items-center justify-between">
                      <Badge variant={fb.type === 'COMPLAINT' ? 'destructive' : 'success'}>
                        {fb.type} {fb.rating ? `· ★${fb.rating}` : ''}
                      </Badge>
                      <span className="text-[10px] text-muted-foreground">{fb.status}</span>
                    </div>
                    <p className="mt-1">{fb.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
