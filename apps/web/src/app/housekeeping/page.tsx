'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { CheckCircle2, Play, Wrench, RefreshCw } from 'lucide-react';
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

export default function HousekeepingPage() {
  const [board, setBoard] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [maintOpen, setMaintOpen] = useState(false);
  const [maintForm, setMaintForm] = useState({
    physicalRoomId: '',
    title: '',
    description: '',
    priority: 'MEDIUM',
  });

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch('/housekeeping/board');
      setBoard(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const updateRoomStatus = async (roomId: string, housekeepingStatus: string) => {
    await apiFetch(`/housekeeping/rooms/${roomId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ housekeepingStatus }),
    });
    await loadBoard();
  };

  const updateTask = async (taskId: string, status: string) => {
    await apiFetch(`/housekeeping/tasks/${taskId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    await loadBoard();
  };

  const handleReportMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/housekeeping/maintenance', {
      method: 'POST',
      body: JSON.stringify({
        ...maintForm,
        physicalRoomId: maintForm.physicalRoomId || undefined,
      }),
    });
    setMaintOpen(false);
    setMaintForm({ physicalRoomId: '', title: '', description: '', priority: 'MEDIUM' });
    await loadBoard();
  };

  return (
    <AppShell
      title="Housekeeping & Room Readiness"
      breadcrumb="O01 Housekeeping"
      actions={
        <>
          <div className="text-xs text-muted-foreground">
            Verifying a cleaning task automatically marks the room Ready for Check-In and notifies Front Office.
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadBoard} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </Button>
            <Button size="sm" variant="secondary" onClick={() => setMaintOpen(true)}>
              <Wrench className="h-3.5 w-3.5" /> Report Maintenance Issue
            </Button>
          </div>
        </>
      }
    >
      {/* Mobile-friendly Room Status Cards */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {(board?.rooms || []).map((room: any) => (
          <Card key={room.id}>
            <CardContent className="p-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold">Room {room.roomNumber}</div>
                  <div className="text-muted-foreground">{room.roomCategory?.name}</div>
                </div>
                <Badge
                  variant={
                    room.housekeepingStatus === 'READY_FOR_CHECKIN'
                      ? 'success'
                      : room.housekeepingStatus === 'DIRTY' || room.housekeepingStatus === 'UNDER_MAINTENANCE'
                        ? 'destructive'
                        : 'gold'
                  }
                >
                  {room.housekeepingStatus.replace(/_/g, ' ')}
                </Badge>
              </div>
              <Select
                value={room.housekeepingStatus}
                onChange={(e) => updateRoomStatus(room.id, e.target.value)}
                className="h-8 text-xs"
              >
                <option value="DIRTY">Dirty</option>
                <option value="CLEANING_IN_PROGRESS">Cleaning in Progress</option>
                <option value="CLEAN">Clean</option>
                <option value="INSPECTED">Inspected</option>
                <option value="READY_FOR_CHECKIN">Ready for Check-In</option>
                <option value="UNDER_MAINTENANCE">Under Maintenance</option>
              </Select>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Cleaning Tasks & Maintenance Requests */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Housekeeping Task Queue ({board?.tasks?.length || 0})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {!board?.tasks?.length ? (
              <p className="py-6 text-center text-muted-foreground">No active cleaning tasks.</p>
            ) : (
              board.tasks.map((t: any) => (
                <div key={t.id} className="flex items-center justify-between rounded-md border border-border p-3">
                  <div>
                    <div className="font-semibold">
                      Room {t.physicalRoom?.roomNumber} · {t.taskType.replace(/_/g, ' ')}
                    </div>
                    <div className="text-muted-foreground">{t.notes || 'Standard turnover'}</div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={t.status === 'VERIFIED' ? 'success' : 'gold'}>{t.status}</Badge>
                    {t.status === 'PENDING' && (
                      <Button size="sm" variant="outline" onClick={() => updateTask(t.id, 'IN_PROGRESS')}>
                        <Play className="h-3 w-3" /> Start
                      </Button>
                    )}
                    {t.status === 'IN_PROGRESS' && (
                      <Button size="sm" variant="secondary" onClick={() => updateTask(t.id, 'COMPLETED')}>
                        Done
                      </Button>
                    )}
                    {t.status === 'COMPLETED' && (
                      <Button size="sm" onClick={() => updateTask(t.id, 'VERIFIED')}>
                        <CheckCircle2 className="h-3 w-3" /> Verify Ready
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
            <CardTitle>Maintenance Reports ({board?.maintenance?.length || 0})</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-xs">
            {!board?.maintenance?.length ? (
              <p className="py-6 text-center text-muted-foreground">No maintenance issues reported.</p>
            ) : (
              board.maintenance.map((m: any) => (
                <div key={m.id} className="flex items-center justify-between rounded-md border border-border p-3">
                  <div>
                    <div className="font-semibold">
                      {m.title} {m.physicalRoom ? `(Room ${m.physicalRoom.roomNumber})` : ''}
                    </div>
                    <div className="text-muted-foreground">{m.description}</div>
                  </div>
                  <Badge variant={m.status === 'COMPLETED' ? 'success' : 'destructive'}>{m.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Modal open={maintOpen} onClose={() => setMaintOpen(false)} title="Report Maintenance Issue">
        <form onSubmit={handleReportMaintenance} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium">Room (Optional)</label>
            <Select value={maintForm.physicalRoomId} onChange={(e) => setMaintForm({ ...maintForm, physicalRoomId: e.target.value })}>
              <option value="">Common Area / General</option>
              {(board?.rooms || []).map((r: any) => (
                <option key={r.id} value={r.id}>Room {r.roomNumber}</option>
              ))}
            </Select>
          </div>
          <div>
            <label className="mb-1 block font-medium">Issue Title *</label>
            <Input required value={maintForm.title} onChange={(e) => setMaintForm({ ...maintForm, title: e.target.value })} placeholder="e.g. Shower mixer leak" />
          </div>
          <div>
            <label className="mb-1 block font-medium">Description *</label>
            <Input required value={maintForm.description} onChange={(e) => setMaintForm({ ...maintForm, description: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setMaintOpen(false)}>Cancel</Button>
            <Button type="submit">Submit Report</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
