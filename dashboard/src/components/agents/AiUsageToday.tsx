// One line on the Agents page: how much of today's limit on automatic AI use is spent. It looks
// again while the page is open, since a search spends calls as it runs. Nothing is shown when the
// backend cannot give the count.
import { useEffect, useState } from 'react';
import { API_URL } from '../../auth/firebase.ts';
import { loadAiUsage, usageLine, type AiUsage } from '../../lib/aiUsage.ts';
import { Card } from '../Page.tsx';

const REFRESH_MS = 15_000;

/** `running` makes it look again as soon as a search starts or stops. */
export function AiUsageToday({ running }: { running: boolean }) {
  const [usage, setUsage] = useState<AiUsage | null>(null);
  useEffect(() => {
    let gone = false;
    const look = () =>
      void loadAiUsage(API_URL).then((next) => {
        // A look that fails keeps the last count on screen.
        if (!gone && next) setUsage(next);
      });
    look();
    const timer = window.setInterval(look, REFRESH_MS);
    return () => {
      gone = true;
      clearInterval(timer);
    };
  }, [running]);

  if (!usage) return null;
  return (
    <Card className="mb-4 px-4 py-3">
      <p className="text-sm text-ink-2 tabular-nums">{usageLine(usage)}</p>
    </Card>
  );
}
