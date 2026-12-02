'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { RefreshCw, AlertTriangle, ExternalLink } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';

export default function IntegrationsPage() {
  const [data, setData] = useState<any>(null);
  const [syncing, setSyncing] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const res = await apiFetch('/integrations/status');
    setData(res);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleSync = async (provider: string) => {
    setSyncing(provider);
    try {
      await apiFetch(`/integrations/sync/${provider}`, { method: 'POST' });
      await loadData();
    } finally {
      setSyncing(null);
    }
  };

  return (
    <AppShell
      title="Channel Management & External Integrations"
      breadcrumb="I01 Integrations"
      actions={
        <>
          <div className="text-xs text-muted-foreground">
            External OTA/Gateway connectors without partner credentials are clearly labeled as Simulated Mock Connectors.
          </div>
          <Link href="/book" target="_blank">
            <Button size="sm" variant="gold">
              Open Live Booking Website <ExternalLink className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </>
      }
    >
      <div className="grid gap-3 md:grid-cols-2">
        {(data?.connectors || []).map((c: any) => (
          <Card key={c.provider}>
            <CardContent className="p-4 space-y-2.5 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-semibold text-sm">{c.label}</div>
                  <div className="text-muted-foreground">{c.statusLabel}</div>
                </div>
                <Badge variant={c.isSimulated ? 'gold' : 'success'}>
                  {c.isSimulated ? 'SIMULATED' : 'LIVE'}
                </Badge>
              </div>
              <div className="flex items-center justify-between pt-1">
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  {c.isStale && <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />}
                  <span>
                    Last Sync: {c.lastSyncAt ? new Date(c.lastSyncAt).toLocaleString() : 'Never synced'}
                  </span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={syncing === c.provider}
                  onClick={() => handleSync(c.provider)}
                >
                  <RefreshCw className={`h-3 w-3 ${syncing === c.provider ? 'animate-spin' : ''}`} />
                  {c.isSimulated ? 'Run Mock Sync' : 'Verify Sync'}
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle>Integration Synchronization Logs</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-xs">
          {!data?.logs?.length ? (
            <p className="py-6 text-center text-muted-foreground">No synchronization logs recorded yet.</p>
          ) : (
            data.logs.map((log: any) => (
              <div key={log.id} className="flex items-center justify-between py-2.5">
                <div>
                  <span className="font-semibold">{log.provider}</span> · {log.direction} ·{' '}
                  <Badge variant={log.isSimulated ? 'gold' : 'success'}>{log.status}</Badge>
                </div>
                <div className="text-muted-foreground">{new Date(log.createdAt).toLocaleString()}</div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </AppShell>
  );
}
