// Settings > AI use: the daily limit on the AI calls BearRok makes on its own. Calls the student
// starts are counted but never refused.
import { Gauge } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import { API_URL } from '../../auth/firebase.ts';
import { CAP_PROBLEM, CAP_RANGE, loadAiUsage, parseCap, saveAiCap, searchesHint } from '../../lib/aiUsage.ts';
import { Card } from '../Page.tsx';
import { ActionButton, Note, Row, Status } from '../settingsParts.tsx';

export function AiLimit() {
  // The limit the backend holds: undefined while asking, null when it cannot be read.
  const [cap, setCap] = useState<number | null | undefined>(undefined);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let gone = false;
    void loadAiUsage(API_URL).then((usage) => {
      if (gone) return;
      setCap(usage?.cap ?? null);
      if (usage) setText(String(usage.cap));
    });
    return () => {
      gone = true;
    };
  }, []);

  const save = async () => {
    const next = parseCap(text);
    if (next === null) {
      setResult({ kind: 'error', text: CAP_PROBLEM });
      return;
    }
    setBusy(true);
    setResult(null);
    const out = await saveAiCap(API_URL, next);
    if ('usage' in out) {
      setCap(out.usage.cap);
      setText(String(out.usage.cap));
      setResult({ kind: 'ok', text: 'Saved.' });
    } else setResult({ kind: 'error', text: out.error });
    setBusy(false);
  };

  const shown = parseCap(text) ?? cap;
  return (
    <Card className="p-7">
      <h2 className="text-lg font-semibold tracking-tight">AI use</h2>
      <ul className="mt-6 divide-y divide-line">
        <Row
          icon={<Gauge />}
          title="Daily limit"
          text="When it is reached, automatic searches wait until tomorrow. Searches you start yourself still run."
          status={cap === undefined ? <Status tone="wait">Checking</Status> : cap === null ? <Status tone="warn">Backend not reachable</Status> : null}
        >
          {typeof cap === 'number' && (
            <form
              noValidate
              className="space-y-2"
              onSubmit={(event) => {
                event.preventDefault();
                void save();
              }}
            >
              <label htmlFor="ai-cap" className="block text-sm font-medium text-ink">
                Automatic AI calls a day
              </label>
              <div className="flex flex-wrap items-stretch gap-3">
                <input
                  id="ai-cap"
                  type="number"
                  inputMode="numeric"
                  min={CAP_RANGE.min}
                  max={CAP_RANGE.max}
                  step={1}
                  value={text}
                  onChange={(event) => {
                    setText(event.target.value);
                    setResult(null);
                  }}
                  aria-describedby="ai-cap-hint"
                  className="h-11 w-32 rounded-xl border border-line bg-surface px-3 text-[15px] text-ink"
                />
                <ActionButton type="submit" disabled={busy}>
                  Save
                </ActionButton>
              </div>
              <p id="ai-cap-hint" className="text-sm text-ink-3">
                {shown != null && searchesHint(shown)}
              </p>
              <div role="status">{result && <Note kind={result.kind}>{result.text}</Note>}</div>
            </form>
          )}
        </Row>
      </ul>
    </Card>
  );
}
