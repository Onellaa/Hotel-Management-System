'use client';

import React, { useEffect, useState, useCallback } from 'react';
import { Sparkles, Plus, Send, Calculator } from 'lucide-react';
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

export default function RatesPage() {
  const [plans, setPlans] = useState<any[]>([]);
  const [aiRecs, setAiRecs] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    ratePlanId: '',
    year: 2026,
    month: '',
    seasonName: '',
    baseBbRate: 25000,
    weekendBbRate: 27500,
    extraAdultBbRate: 5000,
    submitForApproval: true,
    notes: '',
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [p, ai] = await Promise.all([
        apiFetch('/rates/plans'),
        apiFetch('/rates/ai-recommendations'),
      ]);
      setPlans(p);
      setAiRecs(ai);
      if (p?.length && !form.ratePlanId) {
        setForm((f) => ({ ...f, ratePlanId: p[0].id }));
      }
    } finally {
      setLoading(false);
    }
  }, [form.ratePlanId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/rates/versions', {
        method: 'POST',
        body: JSON.stringify({
          ratePlanId: form.ratePlanId,
          year: Number(form.year),
          month: form.month ? Number(form.month) : null,
          seasonName: form.seasonName || undefined,
          baseBbRate: Number(form.baseBbRate),
          weekendBbRate: form.weekendBbRate ? Number(form.weekendBbRate) : null,
          extraAdultBbRate: Number(form.extraAdultBbRate),
          submitForApproval: form.submitForApproval,
          notes: form.notes || undefined,
        }),
      });
      setCreateOpen(false);
      await loadData();
    } catch (err: any) {
      setError(err?.message || 'Unable to save rate version.');
    }
  };

  const handleSubmitForApproval = async (versionId: string) => {
    await apiFetch(`/rates/versions/${versionId}/submit`, { method: 'POST' });
    await loadData();
  };

  return (
    <AppShell
      title="Rate Management & Pricing Engine"
      breadcrumb="R03 Rates"
      actions={
        <>
          <div className="text-xs text-muted-foreground">
            All rate revisions require Management approval before operational publication.
          </div>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> New Rate Chart Version
          </Button>
        </>
      }
    >
      {/* Explainable AI Pricing Recommendations */}
      {aiRecs && (
        <Card className="border-accent/40 bg-accent/5">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-accent" />
                Intelligent Rate Recommendations
              </CardTitle>
              <Badge variant="gold">{aiRecs.modelMode.replace(/_/g, ' ')}</Badge>
            </div>
            <p className="text-xs text-muted-foreground">{aiRecs.notice}</p>
          </CardHeader>
          <CardContent className="grid gap-3 md:grid-cols-2">
            {aiRecs.recommendations?.map((rec: any) => (
              <div key={rec.roomCategoryId} className="rounded-lg border border-border bg-card p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm">{rec.categoryName}</span>
                  <Badge variant="outline">{rec.expectedRevParImpact}</Badge>
                </div>
                <div className="flex items-baseline gap-3">
                  <div>
                    <div className="text-[11px] text-muted-foreground">Current BB</div>
                    <div className="font-medium">{formatLkr(rec.currentBaseBbRate)}</div>
                  </div>
                  <div className="text-muted-foreground">→</div>
                  <div>
                    <div className="text-[11px] text-muted-foreground">Recommended BB</div>
                    <div className="text-base font-semibold text-primary">
                      {formatLkr(rec.recommendedBaseBbRate)} ({rec.adjustmentPercent >= 0 ? '+' : ''}{rec.adjustmentPercent}%)
                    </div>
                  </div>
                </div>
                <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                  {rec.explanations.map((ex: string, i: number) => (
                    <li key={i}>{ex}</li>
                  ))}
                </ul>
                <div className="pt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                  <span>Confidence: {rec.confidence}</span>
                  <span className="font-medium text-amber-700 dark:text-amber-400">
                    Manual Approval Required
                  </span>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Rate Plans & Versions */}
      {loading ? (
        <div className="py-8 text-center text-xs text-muted-foreground">Loading rate charts...</div>
      ) : (
        <div className="space-y-4">
          {plans.map((plan) => (
            <Card key={plan.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>{plan.name}</CardTitle>
                    <p className="text-xs text-muted-foreground">{plan.description}</p>
                  </div>
                  <Badge>{plan.roomCategory?.name}</Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-border text-[11px] uppercase text-muted-foreground">
                      <tr>
                        <th className="py-2 pr-3">Period</th>
                        <th className="py-2 pr-3">Season</th>
                        <th className="py-2 pr-3">Base BB</th>
                        <th className="py-2 pr-3">Weekend BB</th>
                        <th className="py-2 pr-3">Extra Adult BB</th>
                        <th className="py-2 pr-3">Meals (B/L/D)</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {plan.versions.map((v: any) => (
                        <tr key={v.id}>
                          <td className="py-2.5 pr-3 font-medium">
                            {v.year}{v.month ? `-${String(v.month).padStart(2, '0')}` : ' (Annual)'} · v{v.versionNumber}
                          </td>
                          <td className="py-2.5 pr-3">{v.seasonName || 'Standard'}</td>
                          <td className="py-2.5 pr-3 font-semibold">{formatLkr(v.baseBbRate)}</td>
                          <td className="py-2.5 pr-3">{v.weekendBbRate ? formatLkr(v.weekendBbRate) : '—'}</td>
                          <td className="py-2.5 pr-3">{formatLkr(v.extraAdultBbRate)}</td>
                          <td className="py-2.5 pr-3 text-muted-foreground">
                            {Number(v.adultBreakfastRate)} / {Number(v.adultLunchRate)} / {Number(v.adultDinnerRate)}
                          </td>
                          <td className="py-2.5 pr-3">
                            <Badge
                              variant={
                                v.status === 'PUBLISHED'
                                  ? 'success'
                                  : v.status === 'PENDING_APPROVAL'
                                    ? 'gold'
                                    : 'outline'
                              }
                            >
                              {v.status.replace('_', ' ')}
                            </Badge>
                          </td>
                          <td className="py-2.5 text-right">
                            {v.status === 'DRAFT' && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => handleSubmitForApproval(v.id)}
                              >
                                <Send className="h-3 w-3" /> Submit
                              </Button>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* New Rate Version Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create Rate Chart Version"
        description="Draft a new annual or monthly rate override. Submit for management approval to publish."
      >
        <form onSubmit={handleCreateVersion} className="space-y-3 text-xs">
          {error && <div className="rounded bg-destructive/10 p-2 text-destructive">{error}</div>}
          <div>
            <label className="mb-1 block font-medium">Rate Plan</label>
            <Select
              value={form.ratePlanId}
              onChange={(e) => setForm({ ...form, ratePlanId: e.target.value })}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.roomCategory?.name})
                </option>
              ))}
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium">Year</label>
              <Input type="number" min={2025} max={2035} value={form.year} onChange={(e) => setForm({ ...form, year: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Month (Blank = Annual)</label>
              <Input type="number" min={1} max={12} placeholder="1-12 or blank" value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block font-medium">Base BB (LKR)</label>
              <Input type="number" required value={form.baseBbRate} onChange={(e) => setForm({ ...form, baseBbRate: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Weekend BB (LKR)</label>
              <Input type="number" value={form.weekendBbRate} onChange={(e) => setForm({ ...form, weekendBbRate: Number(e.target.value) })} />
            </div>
            <div>
              <label className="mb-1 block font-medium">Extra Adult BB</label>
              <Input type="number" value={form.extraAdultBbRate} onChange={(e) => setForm({ ...form, extraAdultBbRate: Number(e.target.value) })} />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-medium">Season Label</label>
            <Input value={form.seasonName} onChange={(e) => setForm({ ...form, seasonName: e.target.value })} placeholder="e.g. April Avurudu Peak" />
          </div>
          <label className="flex items-center gap-2 pt-1">
            <input
              type="checkbox"
              checked={form.submitForApproval}
              onChange={(e) => setForm({ ...form, submitForApproval: e.target.checked })}
            />
            <span>Submit immediately for Management Approval</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button>
            <Button type="submit">Save Rate Version</Button>
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
