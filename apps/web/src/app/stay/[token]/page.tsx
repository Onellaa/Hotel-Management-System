'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { useParams } from 'next/navigation';
import { Leaf, Utensils, ConciergeBell, Receipt, FileSignature, Star, CheckCircle2 } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { formatLkr } from '@/lib/utils';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Select } from '@/components/ui/primitives';

export default function StayGuestPortalPage() {
  const params = useParams();
  const token = String(params?.token || '');

  const [data, setData] = useState<any>(null);
  const [tab, setTab] = useState<'overview' | 'menu' | 'requests' | 'checkin' | 'feedback'>('overview');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [reqForm, setReqForm] = useState({ category: 'TOWELS', description: '' });
  const [checkInForm, setCheckInForm] = useState({ idType: 'Passport', idNumber: '', dietaryNotes: '', preferences: '', digitalSignature: '' });
  const [feedbackForm, setFeedbackForm] = useState({ rating: 5, comment: '' });
  const [cart, setCart] = useState<Record<string, number>>({});

  const loadStay = useCallback(async () => {
    if (!token) return;
    setError(null);
    try {
      const res = await apiFetch(`/public/stay/${encodeURIComponent(token)}`);
      setData(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to load your stay portal. The link may have expired.');
    }
  }, [token]);

  useEffect(() => {
    loadStay();
  }, [loadStay]);

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    await apiFetch(`/public/stay/${encodeURIComponent(token)}/requests`, {
      method: 'POST',
      body: JSON.stringify(reqForm),
    });
    setReqForm({ category: 'TOWELS', description: '' });
    setNotice('Your service request has been routed to our hotel team.');
    await loadStay();
  };

  const handleOrderFood = async () => {
    const items = Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([menuItemId, quantity]) => ({ menuItemId, quantity }));
    if (!items.length) return;
    await apiFetch(`/public/stay/${encodeURIComponent(token)}/orders`, {
      method: 'POST',
      body: JSON.stringify({ items }),
    });
    setCart({});
    setNotice('Your room service order has been sent to the kitchen and posted to your stay folio.');
    await loadStay();
  };

  const handleSelfCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/public/stay/${encodeURIComponent(token)}/check-in`, {
      method: 'POST',
      body: JSON.stringify(checkInForm),
    });
    setNotice('Pre-arrival digital check-in submitted. We look forward to welcoming you!');
    await loadStay();
  };

  const handleFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch(`/public/stay/${encodeURIComponent(token)}/feedback`, {
      method: 'POST',
      body: JSON.stringify({ rating: Number(feedbackForm.rating), comment: feedbackForm.comment }),
    });
    setFeedbackForm({ rating: 5, comment: '' });
    setNotice('Thank you for sharing your feedback with Mud & Leaf.');
  };

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-4">
        <Card className="max-w-md w-full">
          <CardContent className="p-6 text-center space-y-2 text-xs">
            <div className="font-serif text-lg font-semibold text-primary">Mud &amp; Leaf Guest Portal</div>
            <p className="text-destructive">{error}</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!data) {
    return <div className="flex min-h-screen items-center justify-center text-xs text-muted-foreground">Loading your stay portal...</div>;
  }

  return (
    <div className="min-h-screen bg-background text-foreground pb-12">
      <header className="bg-primary text-primary-foreground px-4 py-6">
        <div className="mx-auto max-w-2xl space-y-1">
          <div className="flex items-center gap-2 text-xs opacity-80">
            <Leaf className="h-4 w-4" />
            <span>{data.property.name} · Secure Stay Portal</span>
          </div>
          <h1 className="font-serif text-2xl font-semibold">Welcome, {data.stay.guestName}</h1>
          <div className="text-xs opacity-85">
            {data.stay.reservationCode} · {data.stay.rooms.map((r: any) => `${r.category} (${r.roomNumber})`).join(', ')}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-5 space-y-5">
        {notice && (
          <div className="flex items-center gap-2 rounded-md border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-800 dark:text-emerald-300">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        {/* Navigation Pills */}
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant={tab === 'overview' ? 'default' : 'outline'} onClick={() => setTab('overview')}>
            <Receipt className="h-3.5 w-3.5" /> Stay &amp; Bill
          </Button>
          <Button size="sm" variant={tab === 'menu' ? 'default' : 'outline'} onClick={() => setTab('menu')}>
            <Utensils className="h-3.5 w-3.5" /> Room Service Menu
          </Button>
          <Button size="sm" variant={tab === 'requests' ? 'default' : 'outline'} onClick={() => setTab('requests')}>
            <ConciergeBell className="h-3.5 w-3.5" /> Requests
          </Button>
          <Button size="sm" variant={tab === 'checkin' ? 'default' : 'outline'} onClick={() => setTab('checkin')}>
            <FileSignature className="h-3.5 w-3.5" /> Self Check-In
          </Button>
          <Button size="sm" variant={tab === 'feedback' ? 'default' : 'outline'} onClick={() => setTab('feedback')}>
            <Star className="h-3.5 w-3.5" /> Feedback
          </Button>
        </div>

        {tab === 'overview' && (
          <div className="space-y-4">
            <Card>
              <CardHeader><CardTitle>Stay Details</CardTitle></CardHeader>
              <CardContent className="grid grid-cols-2 gap-3 text-xs">
                <div><span className="text-muted-foreground">Check-in:</span> <strong>{data.stay.checkInDate?.slice(0, 10)}</strong></div>
                <div><span className="text-muted-foreground">Check-out:</span> <strong>{data.stay.checkOutDate?.slice(0, 10)}</strong></div>
                <div><span className="text-muted-foreground">Meal Plan:</span> <strong>{data.stay.mealPlanCode}</strong></div>
                <div><span className="text-muted-foreground">Status:</span> <Badge variant="success">{data.stay.status}</Badge></div>
              </CardContent>
            </Card>

            {data.folio && (
              <Card>
                <CardHeader><CardTitle>Authorized Guest Folio ({data.folio.folioNumber})</CardTitle></CardHeader>
                <CardContent className="space-y-2 text-xs">
                  <div className="flex justify-between"><span>Total Charges</span><span className="font-semibold">{formatLkr(data.folio.totalCharges)}</span></div>
                  <div className="flex justify-between"><span>Payments Received</span><span className="font-semibold text-emerald-700">{formatLkr(data.folio.totalPaid)}</span></div>
                  <div className="flex justify-between border-t border-border pt-2 text-sm font-semibold text-primary">
                    <span>Balance Due</span><span>{formatLkr(data.folio.balanceDue)}</span>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}

        {tab === 'menu' && (
          <Card>
            <CardHeader><CardTitle>In-Room Dining &amp; Services</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              {data.menu.map((item: any) => (
                <div key={item.id} className="flex items-center justify-between border-b border-border pb-2.5">
                  <div>
                    <div className="font-semibold">{item.name}</div>
                    <div className="text-muted-foreground">{item.category} · {formatLkr(item.price)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => setCart((c) => ({ ...c, [item.id]: Math.max(0, (c[item.id] || 0) - 1) }))}>−</Button>
                    <span className="w-5 text-center font-semibold">{cart[item.id] || 0}</span>
                    <Button size="sm" variant="outline" onClick={() => setCart((c) => ({ ...c, [item.id]: (c[item.id] || 0) + 1 }))}>+</Button>
                  </div>
                </div>
              ))}
              <Button className="w-full" onClick={handleOrderFood} disabled={Object.values(cart).every((v) => !v)}>
                Place Room Service Order
              </Button>
            </CardContent>
          </Card>
        )}

        {tab === 'requests' && (
          <Card>
            <CardHeader><CardTitle>Request Housekeeping, Amenities or Maintenance</CardTitle></CardHeader>
            <CardContent className="space-y-4 text-xs">
              <form onSubmit={handleSubmitRequest} className="space-y-3">
                <Select value={reqForm.category} onChange={(e) => setReqForm({ ...reqForm, category: e.target.value })}>
                  <option value="TOWELS">Extra Towels &amp; Amenities</option>
                  <option value="CLEANING">Room Cleaning</option>
                  <option value="LAUNDRY">Laundry Pickup</option>
                  <option value="TRANSPORT">Tuk-tuk / Airport Transport</option>
                  <option value="MAINTENANCE">Report Maintenance Issue</option>
                </Select>
                <Input required value={reqForm.description} onChange={(e) => setReqForm({ ...reqForm, description: e.target.value })} placeholder="How may we assist you?" />
                <Button type="submit" className="w-full">Send Request</Button>
              </form>

              {data.serviceRequests?.length > 0 && (
                <div className="space-y-2 border-t border-border pt-3">
                  <div className="font-semibold">Your Requests</div>
                  {data.serviceRequests.map((r: any) => (
                    <div key={r.id} className="flex items-center justify-between rounded border border-border p-2.5">
                      <div>
                        <span className="font-semibold">{r.category}</span> — {r.description}
                      </div>
                      <Badge variant={r.status === 'COMPLETED' ? 'success' : 'gold'}>{r.status}</Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {tab === 'checkin' && (
          <Card>
            <CardHeader><CardTitle>Pre-Arrival Digital Self Check-In</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleSelfCheckIn} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium">Passport / NIC Number *</label>
                  <Input required value={checkInForm.idNumber} onChange={(e) => setCheckInForm({ ...checkInForm, idNumber: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Dietary Requirements</label>
                  <Input value={checkInForm.dietaryNotes} onChange={(e) => setCheckInForm({ ...checkInForm, dietaryNotes: e.target.value })} />
                </div>
                <div>
                  <label className="mb-1 block font-medium">Digital Signature (Type Full Name) *</label>
                  <Input required value={checkInForm.digitalSignature} onChange={(e) => setCheckInForm({ ...checkInForm, digitalSignature: e.target.value })} placeholder={data.stay.guestName} />
                </div>
                <Button type="submit" className="w-full">Complete Digital Registration</Button>
              </form>
            </CardContent>
          </Card>
        )}

        {tab === 'feedback' && (
          <Card>
            <CardHeader><CardTitle>Share Your Mud &amp; Leaf Experience</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={handleFeedback} className="space-y-3 text-xs">
                <div>
                  <label className="mb-1 block font-medium">Rating (1–5 Stars)</label>
                  <Select value={feedbackForm.rating} onChange={(e) => setFeedbackForm({ ...feedbackForm, rating: Number(e.target.value) })}>
                    <option value={5}>★★★★★ — Exceptional (5)</option>
                    <option value={4}>★★★★☆ — Very Good (4)</option>
                    <option value={3}>★★★☆☆ — Good (3)</option>
                    <option value={2}>★★☆☆☆ — Fair (2)</option>
                    <option value={1}>★☆☆☆☆ — Needs Improvement (1)</option>
                  </Select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Your Comments *</label>
                  <Input required value={feedbackForm.comment} onChange={(e) => setFeedbackForm({ ...feedbackForm, comment: e.target.value })} placeholder="Tell us about your stay..." />
                </div>
                <Button type="submit" className="w-full">Submit Feedback</Button>
              </form>
            </CardContent>
          </Card>
        )}
      </main>
    </div>
  );
}
