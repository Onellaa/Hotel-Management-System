'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { LogIn, LogOut, ArrowLeftRight, RefreshCw, AlertCircle, BedDouble } from 'lucide-react';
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

export default function FrontOfficePage() {
  const [board, setBoard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [checkInTarget, setCheckInTarget] = useState<any>(null);
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [idNumber, setIdNumber] = useState('');

  const [transferTarget, setTransferTarget] = useState<any>(null);
  const [transferRoomId, setTransferRoomId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  const loadBoard = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch('/front-office/board');
      setBoard(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load Front Office board.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const handleCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkInTarget) return;
    setError(null);
    try {
      await apiFetch(`/front-office/reservations/${checkInTarget.id}/check-in`, {
        method: 'POST',
        body: JSON.stringify({
          physicalRoomId: selectedRoomId || undefined,
          idNumber: idNumber || undefined,
        }),
      });
      setCheckInTarget(null);
      setIdNumber('');
      await loadBoard();
    } catch (err: any) {
      setError(err?.message || 'Check-in failed.');
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transferTarget || !transferRoomId) return;
    setError(null);
    try {
      await apiFetch(`/front-office/reservations/${transferTarget.id}/transfer-room`, {
        method: 'POST',
        body: JSON.stringify({ newPhysicalRoomId: transferRoomId, reason: transferReason }),
      });
      setTransferTarget(null);
      setTransferReason('');
      await loadBoard();
    } catch (err: any) {
      setError(err?.message || 'Room transfer failed.');
    }
  };

  const handleCheckOut = async (res: any) => {
    setError(null);
    try {
      await apiFetch(`/front-office/reservations/${res.id}/check-out`, {
        method: 'POST',
        body: JSON.stringify({ allowUnsettledBalance: false }),
      });
      await loadBoard();
    } catch (err: any) {
      if (confirm(`${err?.message}\n\nProceed with checkout override?`)) {
        await apiFetch(`/front-office/reservations/${res.id}/check-out`, {
          method: 'POST',
          body: JSON.stringify({ allowUnsettledBalance: true }),
        });
        await loadBoard();
      }
    }
  };

  const readyRooms = (board?.roomReadiness || []).filter(
    (r: any) => !r.isOccupied && r.housekeepingStatus !== 'UNDER_MAINTENANCE',
  );

  return (
    <AppShell
      title="Front Office Desk"
      breadcrumb="F01 Front Office"
      actions={
        <>
          <div className="text-sm text-muted-foreground">
            Business Date: <strong className="text-foreground">{board?.businessDate || '—'}</strong> (Asia/Colombo)
          </div>
          <Button variant="outline" size="sm" onClick={loadBoard} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh Desk
          </Button>
        </>
      }
    >
      {error && (
        <div className="flex items-center gap-2.5 rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive">
          <AlertCircle className="h-5 w-5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 3D Room Readiness Strip */}
      <section className="space-y-4">
        <h2 className="font-serif text-xl font-semibold">Live Suite &amp; Room Readiness</h2>
        <div className="perspective-stage grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {(board?.roomReadiness || []).map((rm: any) => (
            <div key={rm.id} className="iso-room-tile surface-3d rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <BedDouble className="h-4 w-4" />
                </span>
                {rm.isOccupied && <Badge variant="default">In-House</Badge>}
              </div>
              <div className="font-serif text-xl font-semibold">Room {rm.roomNumber}</div>
              <div className="text-xs text-muted-foreground">{rm.roomCategory?.name}</div>
              <Badge
                variant={
                  rm.housekeepingStatus === 'READY_FOR_CHECKIN'
                    ? 'success'
                    : rm.housekeepingStatus === 'UNDER_MAINTENANCE'
                      ? 'destructive'
                      : 'warning'
                }
                className="text-[11px]"
              >
                {rm.housekeepingStatus.replace(/_/g, ' ')}
              </Badge>
            </div>
          ))}
        </div>
      </section>

      {/* Arrivals & In-House Boards */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card interactive>
          <CardHeader>
            <CardTitle>Today&apos;s Arrivals ({board?.todaysArrivals?.length || 0})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!board?.todaysArrivals?.length ? (
              <p className="py-10 text-center text-muted-foreground">No pending arrivals for today.</p>
            ) : (
              board.todaysArrivals.map((r: any) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/60 p-4">
                  <div className="space-y-1">
                    <div className="font-semibold text-base">
                      {r.guest?.firstName} {r.guest?.lastName}{' '}
                      <span className="text-xs font-normal text-muted-foreground">({r.reservationCode})</span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.rooms?.map((rm: any) => rm.roomCategory?.name).join(', ')} · {r.mealPlanCode} · {r.nights}n
                    </div>
                    {r.folio && Number(r.folio.balanceDue) > 0 && (
                      <div className="text-xs font-medium text-amber-700 dark:text-amber-400">
                        Balance Due: {formatLkr(r.folio.balanceDue)}
                      </div>
                    )}
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setCheckInTarget(r);
                      setSelectedRoomId(r.rooms?.[0]?.physicalRoomId || readyRooms[0]?.id || '');
                    }}
                  >
                    <LogIn className="h-4 w-4" /> Check In
                  </Button>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card interactive>
          <CardHeader>
            <CardTitle>In-House Guests ({board?.inHouse?.length || 0})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {!board?.inHouse?.length ? (
              <p className="py-10 text-center text-muted-foreground">No checked-in guests currently in-house.</p>
            ) : (
              board.inHouse.map((r: any) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border/70 bg-background/60 p-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 font-semibold text-base">
                      <span>{r.guest?.firstName} {r.guest?.lastName}</span>
                      <Badge variant="secondary">
                        Room {r.rooms?.[0]?.physicalRoom?.roomNumber || 'Unassigned'}
                      </Badge>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {r.reservationCode} · Departs {r.checkOutDate?.slice(0, 10)} · {r.mealPlanCode}
                    </div>
                    {r.folio && (
                      <div className={`text-xs font-medium ${Number(r.folio.balanceDue) > 0 ? 'text-amber-700 dark:text-amber-400' : 'text-emerald-700'}`}>
                        Folio Balance: {formatLkr(r.folio.balanceDue)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setTransferTarget(r);
                        setTransferRoomId(readyRooms[0]?.id || '');
                      }}
                      title="Transfer Room"
                    >
                      <ArrowLeftRight className="h-4 w-4" />
                    </Button>
                    <Button size="sm" variant="gold" onClick={() => handleCheckOut(r)}>
                      <LogOut className="h-4 w-4" /> Check Out
                    </Button>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Modal
        open={Boolean(checkInTarget)}
        onClose={() => setCheckInTarget(null)}
        title={`Guest Check-In — ${checkInTarget?.reservationCode || ''}`}
        description="Assign an available physical room and record guest identification."
      >
        <form onSubmit={handleCheckIn} className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <label className="block font-medium">Allocate Physical Room</label>
            <Select value={selectedRoomId} onChange={(e) => setSelectedRoomId(e.target.value)}>
              <option value="">Auto-assign later</option>
              {readyRooms.map((rm: any) => (
                <option key={rm.id} value={rm.id}>
                  Room {rm.roomNumber} ({rm.roomCategory?.name} — {rm.housekeepingStatus})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="block font-medium">NIC / Passport Number (Registration)</label>
            <Input
              value={idNumber}
              onChange={(e) => setIdNumber(e.target.value)}
              placeholder="Optional ID verification"
            />
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <Button type="button" variant="outline" onClick={() => setCheckInTarget(null)}>Cancel</Button>
            <Button type="submit">Complete Check-In</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title={`Transfer Room — ${transferTarget?.reservationCode || ''}`}
        description="Previous room will automatically be marked Dirty with a Housekeeping turnover task."
      >
        <form onSubmit={handleTransfer} className="space-y-4 text-sm">
          <div className="space-y-1.5">
            <label className="block font-medium">New Physical Room</label>
            <Select value={transferRoomId} onChange={(e) => setTransferRoomId(e.target.value)}>
              {readyRooms.map((rm: any) => (
                <option key={rm.id} value={rm.id}>
                  Room {rm.roomNumber} ({rm.roomCategory?.name})
                </option>
              ))}
            </Select>
          </div>
          <div className="space-y-1.5">
            <label className="block font-medium">Transfer Reason</label>
            <Input
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="e.g. Guest requested terrace view"
            />
          </div>
          <div className="flex justify-end gap-3 pt-3">
            <Button type="button" variant="outline" onClick={() => setTransferTarget(null)}>Cancel</Button>
            <Button type="submit">Confirm Transfer</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
