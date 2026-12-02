'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Download, RefreshCw, AlertTriangle, Printer } from 'lucide-react';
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
} from '@/components/ui/primitives';

export default function FinancialReportsPage() {
  const [report, setReport] = useState<any>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (fromDate) qs.set('fromDate', fromDate);
      if (toDate) qs.set('toDate', toDate);
      const data = await apiFetch(`/reports/financial-suite?${qs.toString()}`);
      setReport(data);
    } catch (err: any) {
      setError(err?.message || 'Unable to load financial reports.');
    } finally {
      setLoading(false);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportPnL = () => {
    if (!report) return;
    exportToCsv(`mud-and-leaf-pnl-${report.period.fromDate}-to-${report.period.toDate}.csv`, [
      { ...report.period, ...report.profitAndLoss, ...report.occupancyMetrics },
    ]);
  };

  return (
    <AppShell
      title="Financial Reporting Suite"
      breadcrumb="M02 Financial Reports"
      actions={
        <>
          <div className="flex items-center gap-2">
            <Input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="w-36 text-xs" />
            <Input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="w-36 text-xs" />
            <Button variant="outline" size="sm" onClick={loadReport} disabled={loading}>
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Run Report
            </Button>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print / PDF
            </Button>
            <Button size="sm" onClick={handleExportPnL} disabled={!report}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
        </>
      }
    >
      {error && <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">{error}</div>}

      {report && (
        <>
          <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-[11px] text-muted-foreground flex items-center justify-between">
            <span>{report.disclaimer}</span>
            <Badge variant="outline">
              Period: {report.period.fromDate} → {report.period.toDate} ({report.period.periodDays}d)
            </Badge>
          </div>

          {/* Profit & Loss Statement */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Operational Profit &amp; Loss Statement (LKR)</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border text-xs">
                <Row label="Confirmed Reservation Value (Booked)" value={formatLkr(report.profitAndLoss.confirmedReservationValue)} />
                <Row label="Actual Earned Revenue (Checked-In + Completed)" value={formatLkr(report.profitAndLoss.actualEarnedRevenue)} bold />
                <Row label="Less: Processed Refunds" value={`(${formatLkr(report.profitAndLoss.processedRefunds)})`} />
                <Row label="Less: Approved Operating Expenses" value={`(${formatLkr(report.profitAndLoss.totalExpenses)})`} />
                <Row
                  label={`Operating Profit (${report.profitAndLoss.operatingMarginPct}% Margin)`}
                  value={formatLkr(report.profitAndLoss.operatingProfit)}
                  bold
                  highlight
                />
                <Row label="Total Cash Collected (incl. Advance Deposits)" value={formatLkr(report.profitAndLoss.totalCashCollected)} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Occupancy, ADR &amp; RevPAR Summary</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border text-xs">
                <Row label="Active Physical Rooms" value={report.occupancyMetrics.physicalRooms} />
                <Row label="Available Room-Nights" value={report.occupancyMetrics.availableRoomNights} />
                <Row label="Sold Room-Nights" value={report.occupancyMetrics.soldRoomNights} />
                <Row label="Period Occupancy Rate" value={`${report.occupancyMetrics.occupancyPct}%`} bold />
                <Row label="Average Daily Rate (ADR)" value={formatLkr(report.occupancyMetrics.adr)} bold />
                <Row label="Revenue per Available Room (RevPAR)" value={formatLkr(report.occupancyMetrics.revPar)} bold highlight />
              </CardContent>
            </Card>
          </div>

          {/* Anomaly Detection */}
          {report.anomalies?.length > 0 && (
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="h-4 w-4" /> Financial Anomaly Detection ({report.anomalies.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {report.anomalies.map((a: any, idx: number) => (
                  <div key={idx} className="rounded border border-border bg-card p-2.5">
                    <div className="font-semibold">{a.title}</div>
                    <div className="text-muted-foreground">{a.detail}</div>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          {/* Room Profitability & Receivables/Payables */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader><CardTitle>Room Category Profitability</CardTitle></CardHeader>
              <CardContent className="divide-y divide-border text-xs">
                {report.roomProfitability.map((rp: any) => (
                  <div key={rp.categoryName} className="flex items-center justify-between py-2.5">
                    <div>
                      <div className="font-semibold">{rp.categoryName}</div>
                      <div className="text-muted-foreground">
                        {rp.roomNightsSold} room-nights · ADR {formatLkr(rp.adr)}
                      </div>
                    </div>
                    <div className="font-semibold text-primary">{formatLkr(rp.revenue)}</div>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle>Outstanding Guest Receivables &amp; Supplier Payables</CardTitle></CardHeader>
              <CardContent className="space-y-3 text-xs">
                <div>
                  <div className="font-semibold text-muted-foreground mb-1">Guest Balances Due</div>
                  {report.outstandingGuestReceivables.length === 0 ? (
                    <p className="text-muted-foreground">All guest folios settled.</p>
                  ) : (
                    report.outstandingGuestReceivables.map((g: any) => (
                      <div key={g.reservationCode} className="flex justify-between py-1">
                        <span>{g.reservationCode} ({g.guestName})</span>
                        <span className="font-semibold text-amber-700">{formatLkr(g.balanceDue)}</span>
                      </div>
                    ))
                  )}
                </div>
                <div className="border-t border-border pt-2">
                  <div className="font-semibold text-muted-foreground mb-1">Unpaid Supplier Invoices</div>
                  {report.supplierPayables.length === 0 ? (
                    <p className="text-muted-foreground">No unpaid supplier invoices.</p>
                  ) : (
                    report.supplierPayables.map((s: any) => (
                      <div key={s.invoiceNumber} className="flex justify-between py-1">
                        <span>{s.supplierName} ({s.invoiceNumber})</span>
                        <span className="font-semibold text-destructive">{formatLkr(s.outstanding)}</span>
                      </div>
                    ))
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </AppShell>
  );
}

function Row({
  label,
  value,
  bold,
  highlight,
}: {
  label: string;
  value: string | number;
  bold?: boolean;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-2.5">
      <span className={bold ? 'font-semibold' : 'text-muted-foreground'}>{label}</span>
      <span className={`${bold ? 'font-semibold' : ''} ${highlight ? 'text-primary text-sm' : ''}`}>
        {value}
      </span>
    </div>
  );
}
