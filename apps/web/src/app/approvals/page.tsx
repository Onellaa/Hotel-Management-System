'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Check, X } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';

export default function ApprovalsPage() {
  const [approvals, setApprovals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await apiFetch('/admin/approvals');
      setApprovals(list);
    } catch (err: any) {
      setError(err?.message || 'Unable to load approvals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDecision = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setError(null);
    try {
      await apiFetch(`/admin/approvals/${id}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, decisionNotes: `${decision} via Approval Centre` }),
      });
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Unable to submit approval decision.');
    }
  };

  return (
    <AppShell title="Approval Centre" breadcrumb="S01 Approvals">
      {error && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
          {error}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Management &amp; Manager Approval Queue</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <p className="py-8 text-center text-xs text-muted-foreground">Loading approval requests...</p>
          ) : approvals.length === 0 ? (
            <p className="py-8 text-center text-xs text-muted-foreground">No approval requests found.</p>
          ) : (
            <div className="divide-y divide-border text-xs">
              {approvals.map((a) => (
                <div key={a.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant="gold">{a.type.replace(/_/g, ' ')}</Badge>
                      <Badge variant="outline">Requires: {a.requiredRole}</Badge>
                      <Badge
                        variant={
                          a.status === 'APPROVED'
                            ? 'success'
                            : a.status === 'REJECTED'
                              ? 'destructive'
                              : 'warning'
                        }
                      >
                        {a.status}
                      </Badge>
                    </div>
                    <div className="font-medium text-sm">{a.reason || `${a.entityType} (${a.entityId})`}</div>
                    <div className="text-muted-foreground">
                      Requested by {a.requestedBy?.fullName || 'System'} · {new Date(a.createdAt).toLocaleString()}
                      {a.decidedBy && ` · Decided by ${a.decidedBy.fullName}`}
                    </div>
                  </div>
                  {a.status === 'PENDING' && (
                    <div className="flex items-center gap-2">
                      <Button size="sm" onClick={() => handleDecision(a.id, 'APPROVED')}>
                        <Check className="h-3.5 w-3.5" /> Approve
                      </Button>
                      <Button size="sm" variant="destructive" onClick={() => handleDecision(a.id, 'REJECTED')}>
                        <X className="h-3.5 w-3.5" /> Reject
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
