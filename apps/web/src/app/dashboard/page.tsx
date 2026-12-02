'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import {
  BedDouble,
  CalendarCheck2,
  Download,
  RefreshCw,
  TrendingUp,
  Wallet,
  AlertTriangle,
  ArrowUpRight,
  Plus,
  DoorOpen,
  Bot,
  Sparkles,
  CheckCircle2,
  Clock,
  Wrench,
} from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { useAuth } from '@/components/providers';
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
  Select,
  TiltCard3D,
} from '@/components/ui/primitives';

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<any>(null);
  const [categories, setCategories] = useState<any[]>([]);
  const [physicalRooms, setPhysicalRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [roomCategoryId, setRoomCategoryId] = useState('');
  const [channel, setChannel] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      if (roomCategoryId) qs.set('roomCategoryId', roomCategoryId);
      if (channel) qs.set('channel', channel);

      const [summary, cats, rooms] = await Promise.all([
        apiFetch(`/dashboard/summary?${qs.toString()}`),
        apiFetch('/rooms/categories').catch(() => []),
        apiFetch('/rooms/physical').catch(() => []),
      ]);
      setData(summary);
      setCategories(cats);
      setPhysicalRooms(rooms);
    } catch (err: any) {
      setError(err?.message || 'Failed to load dashboard summary.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate, roomCategoryId, channel]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kpis = data?.kpis;

  const handleExport = () => {
    if (!kpis) return;
    exportToCsv(`mud-and-leaf-kpis-${data.asOfDate}.csv`, [kpis]);
  };

  return (
    <AppShell
      title="Management Dashboard"
      breadcrumb="M01 Executive Overview"
      actions={
        <>
          <div className="flex flex-wrap items-center gap-3">
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-40"
              aria-label="From date"
            />
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-40"
              aria-label="To date"
            />
            <Select
              value={roomCategoryId}
              onChange={(e) => setRoomCategoryId(e.target.value)}
              className="w-44"
            >
              <option value="">All Room Categories</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
            <Select
              value={channel}
              onChange={(e) => setChannel(e.target.value)}
              className="w-44"
            >
              <option value="">All Booking Channels</option>
              <option value="DIRECT">Direct</option>
              <option value="BOOKING_COM">Booking.com</option>
              <option value="TRAVEL_AGENT">Travel Agent</option>
              <option value="WALK_IN">Walk-in</option>
              <option value="HOTEL_WEBSITE">Hotel Website</option>
            </Select>
          </div>
          <div className="flex items-center gap-2.5">
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Button variant="outline" size="sm" onClick={handleExport} disabled={!kpis}>
              <Download className="h-4 w-4" />
              Export KPIs
            </Button>
          </div>
        </>
      }
    >
      {/* 3D Luxury Welcome Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#163626] via-[#1D4632] to-[#112A1E] p-7 sm:p-9 text-white shadow-[0_24px_50px_-16px_rgba(20,54,38,0.45)] border border-white/10">
        <div className="pointer-events-none absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#C5A059]/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 left-1/3 h-64 w-64 rounded-full bg-[#6B8E78]/20 blur-3xl" />

        <div className="relative z-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-xs font-medium text-[#F2DCAA] backdrop-blur-sm">
              <Sparkles className="h-3.5 w-3.5" />
              <span>{user?.activeProperty?.name || 'Mud & Leaf Sanctuary'} · {data?.asOfDate || 'Live'} (Asia/Colombo)</span>
            </div>
            <h2 className="font-serif text-3xl sm:text-4xl font-semibold tracking-tight">
              Good day, {user?.fullName?.split(' ')[0] || 'Manager'}.
            </h2>
            <p className="text-sm sm:text-base text-white/75 leading-relaxed">
              {kpis
                ? `${kpis.availableRooms} of ${kpis.totalRooms} rooms are available today with ${kpis.todaysArrivals} arrival(s) and ${kpis.occupancyPercentage}% occupancy.`
                : 'Loading live property intelligence and room availability...'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Link href="/reservations">
              <Button variant="gold" size="default">
                <Plus className="h-4 w-4" /> New Reservation
              </Button>
            </Link>
            <Link href="/front-office">
              <Button variant="outline" size="default" className="bg-white/10 text-white border-white/20 hover:bg-white/20">
                <DoorOpen className="h-4 w-4" /> Front Office
              </Button>
            </Link>
            <Link href="/assistant">
              <Button variant="outline" size="default" className="bg-white/10 text-white border-white/20 hover:bg-white/20">
                <Bot className="h-4 w-4" /> Ask AI
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Card key={i} className="h-32 animate-pulse bg-muted/40" />
          ))}
        </div>
      ) : kpis ? (
        <>
          {/* Interactive 3D Isometric Architectural Room Map */}
          {physicalRooms.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-xl font-semibold tracking-tight">
                    3D Sanctuary Room Overview
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Live architectural status of every suite and room — hover or click to manage inventory.
                  </p>
                </div>
                <Link
                  href="/inventory"
                  className="inline-flex items-center gap-1.5 text-sm font-semibold text-primary hover:underline"
                >
                  Open Availability Matrix <ArrowUpRight className="h-4 w-4" />
                </Link>
              </div>

              <div className="perspective-stage grid gap-5 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                {physicalRooms.map((room: any) => {
                  const isReady = room.housekeepingStatus === 'READY_FOR_CHECKIN';
                  const isMaint = room.housekeepingStatus === 'UNDER_MAINTENANCE';
                  return (
                    <Link key={room.id} href="/inventory" className="block">
                      <div
                        className={`iso-room-tile rounded-2xl p-5 border shadow-lg cursor-pointer ${
                          isMaint
                            ? 'bg-gradient-to-br from-red-50 to-red-100/70 dark:from-red-950/50 dark:to-red-900/30 border-red-200 dark:border-red-800/60'
                            : isReady
                              ? 'surface-3d border-emerald-500/30'
                              : 'bg-gradient-to-br from-amber-50 to-amber-100/60 dark:from-amber-950/40 dark:to-amber-900/20 border-amber-300/60'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-3">
                          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                            {isMaint ? <Wrench className="h-4 w-4 text-destructive" /> : isReady ? <CheckCircle2 className="h-4 w-4 text-emerald-600" /> : <Clock className="h-4 w-4 text-amber-600" />}
                          </span>
                          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                            {room.roomCategory?.code}
                          </span>
                        </div>
                        <div className="font-serif text-xl font-semibold text-foreground">
                          Room {room.roomNumber}
                        </div>
                        <div className="text-xs text-muted-foreground mt-0.5 truncate">
                          {room.roomCategory?.name}
                        </div>
                        <div className="mt-3.5">
                          <Badge
                            variant={isReady ? 'success' : isMaint ? 'destructive' : 'warning'}
                            className="text-[11px]"
                          >
                            {room.housekeepingStatus.replace(/_/g, ' ')}
                          </Badge>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Spacious 3D Operational KPI Cards */}
          <section className="space-y-4">
            <h2 className="font-serif text-xl font-semibold tracking-tight">
              Occupancy &amp; Booking Pulse
            </h2>
            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              <HeroKpiCard
                label="Occupancy Rate"
                value={`${kpis.occupancyPercentage}%`}
                sub={`${kpis.occupiedRooms} in-house · ${kpis.reservedRooms} arriving`}
                icon={<TrendingUp className="h-5 w-5" />}
                tone="primary"
              />
              <HeroKpiCard
                label="Available Rooms Today"
                value={`${kpis.availableRooms} / ${kpis.totalRooms}`}
                sub={`${kpis.roomsOnHold} on 24h hold · ${kpis.outOfServiceRooms} OOS`}
                icon={<BedDouble className="h-5 w-5" />}
                tone="emerald"
              />
              <HeroKpiCard
                label="Arrivals & Departures"
                value={`${kpis.todaysArrivals} In · ${kpis.todaysDepartures} Out`}
                sub="Today's front desk movement"
                icon={<DoorOpen className="h-5 w-5" />}
                tone="gold"
              />
              <HeroKpiCard
                label="Confirmed Bookings"
                value={kpis.confirmedBookings}
                sub={`${kpis.completedBookings} completed · ${kpis.cancelledBookings} cancelled`}
                icon={<CalendarCheck2 className="h-5 w-5" />}
                tone="neutral"
              />
            </div>
          </section>

          {/* Spacious Financial KPIs (Backend RBAC-enforced) */}
          {data.canViewFinancials ? (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-serif text-xl font-semibold tracking-tight">
                    Financial Performance
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    Clear separation of Booked Reservation Value, Actual Earned Revenue, and Cash Collected.
                  </p>
                </div>
                <Badge variant="gold">LKR · Live Operational Ledger</Badge>
              </div>

              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <HeroKpiCard
                  label="Total Reservation Value"
                  value={formatLkr(kpis.totalReservationValue)}
                  sub="Confirmed + Completed stays"
                  icon={<CalendarCheck2 className="h-5 w-5" />}
                  tone="neutral"
                />
                <HeroKpiCard
                  label="Actual Earned Revenue"
                  value={formatLkr(kpis.actualEarnedRevenue)}
                  sub={`ADR: ${formatLkr(kpis.adr)} · RevPAR: ${formatLkr(kpis.revPar)}`}
                  icon={<TrendingUp className="h-5 w-5" />}
                  tone="primary"
                />
                <HeroKpiCard
                  label="Cash Collected"
                  value={formatLkr(kpis.totalPaymentsReceived)}
                  sub={`Advance deposits: ${formatLkr(kpis.advancePayments)}`}
                  icon={<Wallet className="h-5 w-5" />}
                  tone="emerald"
                />
                <HeroKpiCard
                  label="Operating Profit"
                  value={formatLkr(kpis.operatingProfit)}
                  sub={`Expenses: ${formatLkr(kpis.totalExpenses)} · Due: ${formatLkr(kpis.outstandingBalances)}`}
                  icon={<Sparkles className="h-5 w-5" />}
                  tone={kpis.operatingProfit >= 0 ? 'gold' : 'danger'}
                />
              </div>
            </section>
          ) : (
            <Card className="border-dashed">
              <CardContent className="flex items-center gap-3 py-5 text-sm text-muted-foreground">
                <AlertTriangle className="h-5 w-5 text-accent" />
                Financial KPIs are restricted to authorized management and accounting roles.
              </CardContent>
            </Card>
          )}

          {/* Spacious Elevated Analytics Charts */}
          <section className="grid gap-6 lg:grid-cols-2">
            <Card interactive>
              <CardHeader>
                <CardTitle>14-Day Forward Occupancy Forecast (%)</CardTitle>
                <p className="text-xs text-muted-foreground">
                  Projected occupancy curve across all active physical rooms.
                </p>
              </CardHeader>
              <CardContent className="h-72 pt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.analytics.forwardOccupancyForecast}>
                    <defs>
                      <linearGradient id="occGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1B3B2B" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#6B8E78" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} tickFormatter={(v) => v.slice(5)} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} unit="%" />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="occupancyPct"
                      name="Occupancy %"
                      stroke="#1B3B2B"
                      strokeWidth={2.5}
                      fill="url(#occGrad)"
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {data.canViewFinancials ? (
              <Card interactive>
                <CardHeader>
                  <CardTitle>Revenue vs. Cash vs. Expenses (LKR)</CardTitle>
                  <p className="text-xs text-muted-foreground">
                    Real-time comparison of booked value, earned revenue, cash flow, and operating costs.
                  </p>
                </CardHeader>
                <CardContent className="h-72 pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.analytics.revenueVsExpenses}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                      <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip formatter={(val: any) => formatLkr(val)} />
                      <Bar dataKey="amount" fill="#1B3B2B" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            ) : (
              <Card interactive>
                <CardHeader>
                  <CardTitle>Booking Channel Mix</CardTitle>
                </CardHeader>
                <CardContent className="h-72 pt-2">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.analytics.channelPerformance}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.18} />
                      <XAxis dataKey="channel" tick={{ fontSize: 12 }} />
                      <YAxis tick={{ fontSize: 12 }} />
                      <Tooltip />
                      <Bar dataKey="bookings" fill="#6B8E78" radius={[8, 8, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            )}
          </section>

          {/* Category & Channel Performance Cards */}
          <section className="grid gap-6 lg:grid-cols-2">
            <Card interactive>
              <CardHeader>
                <CardTitle>Room Category Performance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.analytics.categoryPerformance.map((cat: any) => (
                  <div
                    key={cat.categoryId}
                    className="flex items-center justify-between rounded-xl border border-border/60 bg-background/50 p-4"
                  >
                    <div>
                      <div className="font-semibold text-sm">{cat.name}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {cat.physicalRooms} physical room(s) · {cat.bookings} booking(s)
                      </div>
                    </div>
                    {data.canViewFinancials && (
                      <div className="font-serif text-lg font-semibold text-primary">
                        {formatLkr(cat.revenue)}
                      </div>
                    )}
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card interactive>
              <CardHeader>
                <CardTitle>Booking Channel Performance</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.analytics.channelPerformance.length === 0 ? (
                  <p className="py-8 text-center text-sm text-muted-foreground">
                    No bookings in selected filter range.
                  </p>
                ) : (
                  data.analytics.channelPerformance.map((ch: any) => (
                    <div
                      key={ch.channel}
                      className="flex items-center justify-between rounded-xl border border-border/60 bg-background/50 p-4"
                    >
                      <div>
                        <div className="font-semibold text-sm">{ch.channel.replace('_', ' ')}</div>
                        <div className="text-xs text-muted-foreground mt-0.5">{ch.bookings} reservation(s)</div>
                      </div>
                      {data.canViewFinancials && (
                        <div className="font-serif text-lg font-semibold">{formatLkr(ch.value)}</div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}
    </AppShell>
  );
}

function HeroKpiCard({
  label,
  value,
  sub,
  icon,
  tone = 'primary',
}: {
  label: string;
  value: string | number;
  sub?: string;
  icon: React.ReactNode;
  tone?: 'primary' | 'emerald' | 'gold' | 'neutral' | 'danger';
}) {
  const iconTone =
    tone === 'primary'
      ? 'bg-primary/12 text-primary'
      : tone === 'emerald'
        ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
        : tone === 'gold'
          ? 'bg-accent/20 text-amber-800 dark:text-amber-300'
          : tone === 'danger'
            ? 'bg-destructive/12 text-destructive'
            : 'bg-muted text-foreground';

  return (
    <TiltCard3D className="p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {label}
          </div>
          <div className="font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-foreground pt-1">
            {value}
          </div>
        </div>
        <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl shadow-sm ${iconTone}`}>
          {icon}
        </div>
      </div>
      {sub && <div className="mt-3 text-xs text-muted-foreground">{sub}</div>}
    </TiltCard3D>
  );
}
