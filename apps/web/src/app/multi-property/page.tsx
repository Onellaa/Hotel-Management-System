'use client';

import React, { useEffect, useState } from 'react';
import { Building2, Download } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { exportToCsv, formatLkr } from '@/lib/utils';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle } from '@/components/ui/primitives';

export default function MultiPropertyPage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch('/intelligence/multi-property')
      .then(setData)
      .catch((err) => setError(err?.message || 'Unable to load multi-property report.'));
  }, []);

  return (
    <AppShell
      title="Multi-Property Consolidated Performance"
      breadcrumb="Portfolio BI"
      actions={
        <>
          <div className="text-xs text-muted-foreground">
            Displays only properties explicitly authorized in your user access profile.
          </div>
          <Button
            size="sm"
            variant="outline"
            disabled={!data?.properties?.length}
            onClick={() => exportToCsv('mud-and-leaf-portfolio.csv', data.properties)}
          >
            <Download className="h-3.5 w-3.5" /> Export Portfolio CSV
          </Button>
        </>
      }
    >
      {error && <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">{error}</div>}

      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Portfolio Rooms</div><div className="mt-1 text-xl font-semibold">{data.consolidatedTotals.physicalRooms}</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Consolidated Earned Revenue</div><div className="mt-1 text-xl font-semibold text-primary">{formatLkr(data.consolidatedTotals.earnedRevenue)}</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Consolidated Cash Collected</div><div className="mt-1 text-xl font-semibold">{formatLkr(data.consolidatedTotals.cashCollected)}</div></CardContent></Card>
            <Card><CardContent className="p-4"><div className="text-xs text-muted-foreground">Consolidated Operating Profit</div><div className="mt-1 text-xl font-semibold text-emerald-700 dark:text-emerald-400">{formatLkr(data.consolidatedTotals.operatingProfit)}</div></CardContent></Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-primary" />
                Property Comparison ({data.properties.length} Authorized Properties)
              </CardTitle>
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                  <tr>
                    <th className="py-2 pr-3">Property</th>
                    <th className="py-2 pr-3">Rooms</th>
                    <th className="py-2 pr-3">Bookings</th>
                    <th className="py-2 pr-3 text-right">Earned Revenue</th>
                    <th className="py-2 pr-3 text-right">Cash Collected</th>
                    <th className="py-2 pr-3 text-right">Expenses</th>
                    <th className="py-2 text-right">Operating Profit</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.properties.map((p: any) => (
                    <tr key={p.propertyId}>
                      <td className="py-3 pr-3 font-semibold">
                        {p.name} <Badge variant="outline" className="ml-1">{p.code}</Badge>
                      </td>
                      <td className="py-3 pr-3">{p.physicalRooms}</td>
                      <td className="py-3 pr-3">{p.bookingsCount}</td>
                      <td className="py-3 pr-3 text-right">{formatLkr(p.earnedRevenue)}</td>
                      <td className="py-3 pr-3 text-right">{formatLkr(p.cashCollected)}</td>
                      <td className="py-3 pr-3 text-right">{formatLkr(p.totalExpenses)}</td>
                      <td className="py-3 text-right font-semibold text-primary">{formatLkr(p.operatingProfit)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}
    </AppShell>
  );
}
