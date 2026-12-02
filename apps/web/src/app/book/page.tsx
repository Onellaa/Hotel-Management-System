'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Leaf,
  Calendar,
  Users,
  CheckCircle2,
  Search,
  MapPin,
  Phone,
  Mail,
  ArrowRight,
  Sparkles,
  Wifi,
  Coffee,
  Trees,
} from 'lucide-react';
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
  TiltCard3D,
} from '@/components/ui/primitives';

export default function PublicBookingPage() {
  const todayIso = new Date().toISOString().slice(0, 10);
  const twoDaysIso = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);

  const [showcase, setShowcase] = useState<any>(null);
  const [availability, setAvailability] = useState<any>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [query, setQuery] = useState({
    checkInDate: todayIso,
    checkOutDate: twoDaysIso,
    adults: 2,
    children6To11: 0,
    childrenUnder6: 0,
    mealPlanCode: 'BB',
  });

  const [selectedRoom, setSelectedRoom] = useState<any>(null);
  const [bookingType, setBookingType] = useState<'CONFIRMED' | 'ENQUIRY'>('CONFIRMED');
  const [guestForm, setGuestForm] = useState({ firstName: '', lastName: '', email: '', phone: '', specialRequests: '' });
  const [confirmation, setConfirmation] = useState<any>(null);
  const [submitting, setSubmitting] = useState(false);

  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupForm, setLookupForm] = useState({ reservationCode: '', email: '' });
  const [lookupResult, setLookupResult] = useState<any>(null);

  useEffect(() => {
    apiFetch('/public/hotel').then(setShowcase).catch(() => {});
  }, []);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    setError(null);
    try {
      const res = await apiFetch('/public/availability', {
        method: 'POST',
        body: JSON.stringify({
          ...query,
          adults: Number(query.adults),
          children6To11: Number(query.children6To11),
          childrenUnder6: Number(query.childrenUnder6),
        }),
      });
      setAvailability(res);
    } catch (err: any) {
      setError(err?.message || 'Unable to check availability.');
    } finally {
      setSearching(false);
    }
  };

  const handleCompleteBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedRoom) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await apiFetch('/public/bookings', {
        method: 'POST',
        body: JSON.stringify({
          type: bookingType,
          roomCategoryId: selectedRoom.roomCategoryId,
          ...query,
          adults: Number(query.adults),
          children6To11: Number(query.children6To11),
          childrenUnder6: Number(query.childrenUnder6),
          ...guestForm,
        }),
      });
      setConfirmation(res);
      setSelectedRoom(null);
    } catch (err: any) {
      setError(err?.message || 'Booking could not be completed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLookupResult(null);
    try {
      const res = await apiFetch('/public/lookup', {
        method: 'POST',
        body: JSON.stringify(lookupForm),
      });
      setLookupResult(res);
    } catch (err: any) {
      setError(err?.message || 'Reservation not found.');
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Floating Luxury Header */}
      <header className="sticky top-0 z-30 border-b border-border/60 bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-5 sm:px-8">
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl btn-3d-primary text-white">
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <div className="font-serif text-xl font-semibold text-primary">
                {showcase?.property?.name || 'Mud & Leaf Sanctuary'}
              </div>
              <div className="text-[11px] uppercase tracking-[0.2em] text-muted-foreground">
                Direct Reservations · Live Inventory
              </div>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => setLookupOpen(true)}>
              <Search className="h-4 w-4" /> Manage Booking
            </Button>
            <Link href="/login">
              <Button variant="ghost" size="sm">Staff PMS</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Atmospheric 3D Botanical Hero */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#132E20] via-[#1B3F2D] to-[#0E2218] text-white">
        <div className="pointer-events-none absolute -top-24 right-12 h-96 w-96 rounded-full bg-[#C5A059]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-12 h-80 w-80 rounded-full bg-[#6B8E78]/25 blur-3xl" />

        <div className="relative z-10 mx-auto max-w-6xl px-5 py-16 sm:px-8 sm:py-20 space-y-10">
          <div className="max-w-2xl space-y-4">
            <Badge className="bg-[#C5A059]/20 text-[#F2DCAA] border-[#C5A059]/40 px-4 py-1.5">
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Ella Highlands · Sri Lanka
            </Badge>
            <h1 className="font-serif text-4xl sm:text-5xl font-semibold leading-[1.1] tracking-tight">
              Serene Forest Living, Crafted for Rest.
            </h1>
            <p className="text-base text-white/80 leading-relaxed">
              {showcase?.property?.tagline || 'Check real-time suite availability and reserve directly with instant confirmation.'}
            </p>
          </div>

          {/* Floating 3D Search Bar */}
          <Card className="bg-card/95 text-foreground p-6 sm:p-7">
            <form onSubmit={handleSearch} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6 items-end">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Check-in</label>
                <Input type="date" required value={query.checkInDate} onChange={(e) => setQuery({ ...query, checkInDate: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Check-out</label>
                <Input type="date" required value={query.checkOutDate} onChange={(e) => setQuery({ ...query, checkOutDate: e.target.value })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Adults (12+)</label>
                <Input type="number" min={1} max={4} value={query.adults} onChange={(e) => setQuery({ ...query, adults: Number(e.target.value) })} />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Children (6–11 / &lt;6)</label>
                <div className="flex gap-2">
                  <Input type="number" min={0} max={2} value={query.children6To11} onChange={(e) => setQuery({ ...query, children6To11: Number(e.target.value) })} title="Children aged 6-11" />
                  <Input type="number" min={0} max={2} value={query.childrenUnder6} onChange={(e) => setQuery({ ...query, childrenUnder6: Number(e.target.value) })} title="Children under 6" />
                </div>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">Meal Plan</label>
                <Select value={query.mealPlanCode} onChange={(e) => setQuery({ ...query, mealPlanCode: e.target.value })}>
                  <option value="BB">Bed &amp; Breakfast</option>
                  <option value="HB">Half Board</option>
                  <option value="FB">Full Board</option>
                  <option value="RO">Room Only</option>
                </Select>
              </div>
              <Button type="submit" size="default" disabled={searching} className="w-full h-10">
                <Calendar className="h-4 w-4" /> {searching ? 'Checking...' : 'Check Rates'}
              </Button>
            </form>
          </Card>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-5 py-12 sm:px-8 space-y-12">
        {error && (
          <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
            {error}
          </div>
        )}

        {confirmation && (
          <Card className="border-emerald-600/40 bg-emerald-500/5 p-7 space-y-4">
            <div className="flex items-center gap-2.5 text-emerald-700 dark:text-emerald-400">
              <CheckCircle2 className="h-6 w-6" />
              <h2 className="font-serif text-2xl font-semibold">
                {confirmation.status === 'CONFIRMED' ? 'Your Sanctuary Stay is Confirmed!' : 'Enquiry Received!'}
              </h2>
            </div>
            <div className="grid sm:grid-cols-3 gap-4 text-sm">
              <div><span className="text-muted-foreground">Confirmation Code:</span> <strong>{confirmation.reservationCode}</strong></div>
              <div><span className="text-muted-foreground">Stay:</span> {confirmation.checkInDate?.slice(0, 10)} → {confirmation.checkOutDate?.slice(0, 10)} ({confirmation.nights}n)</div>
              <div><span className="text-muted-foreground">Total Amount:</span> <strong className="text-primary">{formatLkr(confirmation.totalAmount)}</strong></div>
            </div>
            <div className="pt-2">
              <Link href={confirmation.stayPortalUrl}>
                <Button size="default" variant="gold">
                  Open Digital Guest Portal &amp; Self Check-In <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          </Card>
        )}

        {availability ? (
          <section className="space-y-6">
            <h2 className="font-serif text-3xl font-semibold">
              Available Suites ({availability.checkInDate} → {availability.checkOutDate})
            </h2>
            <div className="grid gap-6 md:grid-cols-2">
              {availability.categories.map((cat: any) => (
                <TiltCard3D key={cat.roomCategoryId} className="p-7 flex flex-col justify-between gap-6">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-serif text-2xl font-semibold">{cat.name}</h3>
                      <Badge variant={cat.availableRooms > 0 ? 'success' : 'destructive'}>
                        {cat.availableRooms > 0 ? `${cat.availableRooms} suite(s) left` : 'Sold Out'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground leading-relaxed">{cat.description}</p>
                  </div>

                  <div className="space-y-4">
                    {cat.occupancyError ? (
                      <div className="rounded-xl bg-amber-500/10 p-3.5 text-sm text-amber-800 dark:text-amber-300">
                        {cat.occupancyError}
                      </div>
                    ) : cat.quote ? (
                      <div className="rounded-2xl bg-muted/50 border border-border/60 p-4 space-y-1.5">
                        <div className="flex items-baseline justify-between">
                          <span className="text-sm text-muted-foreground">
                            {cat.quote.nights} night(s) · {query.mealPlanCode}
                          </span>
                          <span className="font-serif text-2xl font-semibold text-primary">
                            {formatLkr(cat.quote.lineTotal)}
                          </span>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          Room: {formatLkr(cat.quote.roomSubtotal)} · Additional Meals: {formatLkr(cat.quote.mealSubtotal)}
                        </div>
                      </div>
                    ) : null}

                    <div className="flex gap-3">
                      <Button
                        className="flex-1"
                        disabled={!cat.isBookable}
                        onClick={() => {
                          setSelectedRoom(cat);
                          setBookingType('CONFIRMED');
                        }}
                      >
                        Book Direct Now
                      </Button>
                      <Button
                        variant="outline"
                        disabled={Boolean(cat.occupancyError)}
                        onClick={() => {
                          setSelectedRoom(cat);
                          setBookingType('ENQUIRY');
                        }}
                      >
                        Send Enquiry
                      </Button>
                    </div>
                  </div>
                </TiltCard3D>
              ))}
            </div>
          </section>
        ) : (
          <section className="space-y-6">
            <div>
              <h2 className="font-serif text-3xl font-semibold">Our Sanctuary Suites</h2>
              <p className="text-sm text-muted-foreground mt-1">
                Intimate eco-luxury spaces surrounded by highland tea estates and misty forest canopy.
              </p>
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              {(showcase?.categories || []).map((c: any) => (
                <TiltCard3D key={c.id} className="p-7 space-y-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="font-serif text-2xl font-semibold">{c.name}</h3>
                      <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{c.description}</p>
                    </div>
                    {c.startingRateLkr && (
                      <Badge variant="gold" className="shrink-0">
                        From {formatLkr(c.startingRateLkr)}
                      </Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-muted-foreground pt-2 border-t border-border/60">
                    <span className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-primary" /> Max {c.maxAdults} Adults{c.maxChildren > 0 ? ` or ${c.maxAdultsWithChildren}A + ${c.maxChildren}C` : ''}</span>
                    <span className="inline-flex items-center gap-1.5"><Coffee className="h-4 w-4 text-primary" /> Highland Breakfast Included</span>
                    <span className="inline-flex items-center gap-1.5"><Trees className="h-4 w-4 text-primary" /> Forest &amp; Garden Views</span>
                    <span className="inline-flex items-center gap-1.5"><Wifi className="h-4 w-4 text-primary" /> High-Speed Wi-Fi</span>
                  </div>
                </TiltCard3D>
              ))}
            </div>
          </section>
        )}

        {showcase?.property && (
          <footer className="border-t border-border pt-8 text-sm text-muted-foreground flex flex-wrap justify-between gap-4">
            <div className="flex flex-wrap gap-6">
              <span className="inline-flex items-center gap-2"><MapPin className="h-4 w-4 text-primary" /> {showcase.property.address}</span>
              <span className="inline-flex items-center gap-2"><Phone className="h-4 w-4 text-primary" /> {showcase.property.phone}</span>
              <span className="inline-flex items-center gap-2"><Mail className="h-4 w-4 text-primary" /> {showcase.property.email}</span>
            </div>
            <div>Check-in {showcase.property.policies?.checkInTime || '14:00'} · Check-out {showcase.property.policies?.checkOutTime || '11:00'}</div>
          </footer>
        )}
      </main>

      <Modal
        open={Boolean(selectedRoom)}
        onClose={() => setSelectedRoom(null)}
        title={bookingType === 'CONFIRMED' ? `Confirm Direct Booking — ${selectedRoom?.name}` : `Send Enquiry — ${selectedRoom?.name}`}
        description={`${query.checkInDate} to ${query.checkOutDate} · ${formatLkr(selectedRoom?.quote?.lineTotal || 0)}`}
      >
        <form onSubmit={handleCompleteBooking} className="space-y-4 text-sm">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block font-medium">First Name *</label>
              <Input required value={guestForm.firstName} onChange={(e) => setGuestForm({ ...guestForm, firstName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="block font-medium">Last Name *</label>
              <Input required value={guestForm.lastName} onChange={(e) => setGuestForm({ ...guestForm, lastName: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="block font-medium">Email *</label>
              <Input type="email" required value={guestForm.email} onChange={(e) => setGuestForm({ ...guestForm, email: e.target.value })} />
            </div>
            <div className="space-y-1.5">
              <label className="block font-medium">Phone *</label>
              <Input required value={guestForm.phone} onChange={(e) => setGuestForm({ ...guestForm, phone: e.target.value })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="block font-medium">Special Requests</label>
            <Input value={guestForm.specialRequests} onChange={(e) => setGuestForm({ ...guestForm, specialRequests: e.target.value })} placeholder="Arrival time, dietary needs, celebrations..." />
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <Button type="button" variant="outline" onClick={() => setSelectedRoom(null)}>Cancel</Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Processing...' : bookingType === 'CONFIRMED' ? 'Confirm Reservation' : 'Submit Enquiry'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal open={lookupOpen} onClose={() => setLookupOpen(false)} title="Reservation Lookup & Guest Portal">
        <form onSubmit={handleLookup} className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <label className="block font-medium">Reservation Code *</label>
            <Input required value={lookupForm.reservationCode} onChange={(e) => setLookupForm({ ...lookupForm, reservationCode: e.target.value })} placeholder="e.g. ML-2026-00001" />
          </div>
          <div className="space-y-1.5">
            <label className="block font-medium">Guest Email *</label>
            <Input type="email" required value={lookupForm.email} onChange={(e) => setLookupForm({ ...lookupForm, email: e.target.value })} />
          </div>
          <Button type="submit" className="w-full">Find My Reservation</Button>

          {lookupResult && (
            <div className="mt-4 rounded-2xl border border-border bg-muted/40 p-4 space-y-2.5">
              <div className="font-semibold text-base">{lookupResult.reservationCode} · {lookupResult.guestName}</div>
              <div>Status: <Badge variant="success">{lookupResult.status}</Badge></div>
              <div>Total: <strong>{formatLkr(lookupResult.totalAmount)}</strong> · Balance: {formatLkr(lookupResult.balanceDue)}</div>
              <Link href={lookupResult.stayPortalUrl} className="block pt-2">
                <Button variant="gold" className="w-full">
                  Open Stay Guest Portal <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>
          )}
        </form>
      </Modal>
    </div>
  );
}
