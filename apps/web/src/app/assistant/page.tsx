'use client';

import React, { useState } from 'react';
import { Bot, Send, ShieldCheck } from 'lucide-react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input } from '@/components/ui/primitives';

const SUGGESTED_QUESTIONS = [
  'How many rooms are available next weekend?',
  'Which guests have outstanding payments?',
  'Which booking channel generates the highest revenue?',
  'What is our current occupancy rate?',
  'Which rooms require maintenance?',
  'How much food should we purchase for next week?',
  'What room prices should we consider for December?',
];

export default function AssistantPage() {
  const [question, setQuestion] = useState('');
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const ask = async (qText: string) => {
    const trimmed = qText.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await apiFetch('/intelligence/assistant', {
        method: 'POST',
        body: JSON.stringify({ question: trimmed }),
      });
      setHistory((prev) => [res, ...prev]);
      setQuestion('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppShell
      title="AI Hotel Management Assistant"
      breadcrumb="Phase 5 Intelligence"
    >
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="h-4 w-4 text-primary" />
            Ask Mud &amp; Leaf Intelligence
          </CardTitle>
          <p className="text-xs text-muted-foreground flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-accent" />
            Answers are retrieved strictly from your authorized property database. Calculated facts are labeled separately from predictions.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
            className="flex gap-2"
          >
            <Input
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder="Ask about availability, occupancy, outstanding balances, food demand, or pricing..."
              className="text-xs"
            />
            <Button type="submit" disabled={loading || !question.trim()}>
              <Send className="h-3.5 w-3.5" /> {loading ? 'Analyzing...' : 'Ask'}
            </Button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {SUGGESTED_QUESTIONS.map((sq) => (
              <button
                key={sq}
                type="button"
                onClick={() => ask(sq)}
                className="rounded-full border border-border bg-muted/50 px-3 py-1 text-[11px] text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                {sq}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      <div className="space-y-4">
        {history.map((item, idx) => (
          <Card key={idx}>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm">{item.question}</CardTitle>
                <div className="flex items-center gap-1.5">
                  <Badge
                    variant={
                      item.dataType === 'CALCULATED_FACT'
                        ? 'success'
                        : item.dataType === 'ACCESS_RESTRICTED'
                          ? 'destructive'
                          : 'gold'
                    }
                  >
                    {item.dataType.replace(/_/g, ' ')}
                  </Badge>
                  <Badge variant="outline">{item.dateRange}</Badge>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <p className="text-sm leading-relaxed">{item.answer}</p>

              {item.recommendations?.length > 0 && (
                <div className="rounded-md bg-primary/5 border border-primary/15 p-3 space-y-1">
                  <div className="font-semibold text-primary">Recommended Actions</div>
                  <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                    {item.recommendations.map((rec: string, i: number) => (
                      <li key={i}>{rec}</li>
                    ))}
                  </ul>
                </div>
              )}

              {item.supportingData && Object.keys(item.supportingData).length > 0 && (
                <details className="rounded-md border border-border p-2.5">
                  <summary className="cursor-pointer font-medium text-muted-foreground">
                    View Supporting Database Records
                  </summary>
                  <pre className="mt-2 overflow-x-auto text-[11px] text-muted-foreground">
                    {JSON.stringify(item.supportingData, null, 2)}
                  </pre>
                </details>
              )}

              <div className="text-[10px] text-muted-foreground">{item.guardrailNotice}</div>
            </CardContent>
          </Card>
        ))}
      </div>
    </AppShell>
  );
}
