import { CursorClick, HardDrives, Lightning, Monitor } from '@phosphor-icons/react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import { ActionButton, Row, Status, Switch } from '../components/settingsParts.tsx';
import { MoreSettings } from './SettingsMore.tsx';
import { ModelConnections } from '../components/ModelConnections.tsx';
import { AiLimit } from '../components/settings/AiLimit.tsx';
import { API_URL } from '../auth/firebase.ts';
import { GoogleConnections } from '../components/settings/GoogleConnections.tsx';
import { ThemePicker } from '../components/ThemePicker.tsx';
import { NotifySettings } from '../components/NotifySettings.tsx';
import { ShortcutSettings } from '../components/ShortcutSettings.tsx';
import { Card, Page } from '../components/Page.tsx';
import { desktopBridge, loadAllowed, saveAllowed, type GrokConnection, type PermissionKind, type PermissionState } from '../lib/desktopBridge.ts';

const permissionRows: { kind: PermissionKind; title: string; icon: ReactNode; text: string; pane: string }[] = [
  { kind: 'screen', title: 'Screen recording', icon: <Monitor />, text: 'Lets an agent see what is on your screen, for example an application form you have open.', pane: 'Screen & System Audio Recording' },
  { kind: 'disk', title: 'Full disk access', icon: <HardDrives />, text: 'Lets an agent read files anywhere on this Mac, such as a résumé or transcript in your documents.', pane: 'Full Disk Access' },
  { kind: 'control', title: 'Control this computer', icon: <CursorClick />, text: 'Lets an agent click and type for you, for example to fill in a form you have approved.', pane: 'Accessibility' },
];

export function Settings() {
  // Settings#connections (from Sheet view, the calendar) scrolls to the Connections card.
  const { hash } = useLocation();
  const connectionsRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (hash === '#connections') connectionsRef.current?.scrollIntoView({ block: 'start' });
  }, [hash]);

  // ---- models -------------------------------------------------------------
  // In the desktop app an xAI API key can be kept, encrypted, on this computer.
  const [connection, setConnection] = useState<GrokConnection | null>(null);
  const [grokKey, setGrokKey] = useState('');
  const [grokBusy, setGrokBusy] = useState(false);
  useEffect(() => {
    void desktopBridge?.grok?.status().then(setConnection, () => {});
  }, []);
  const changeGrok = async (act: () => Promise<GrokConnection>) => {
    setGrokBusy(true);
    try {
      const next = await act();
      setConnection(next);
      if (!next.error) setGrokKey('');
    } finally {
      setGrokBusy(false);
    }
  };
  const ownGrok = connection?.managed ? connection : null;
  // Arriving from "Connect a model first" on the Agents page.
  useEffect(() => {
    if (window.location.hash === '#models') document.getElementById('models')?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  // ---- Desktop permissions -----------------------------------------------
  const onMac = desktopBridge?.platform === 'darwin';
  const [granted, setGranted] = useState<Record<PermissionKind, PermissionState> | null>(null);
  const [allowed, setAllowed] = useState(loadAllowed);
  const refresh = useCallback(() => {
    if (onMac) void desktopBridge!.permissions().then(setGranted);
  }, [onMac]);
  // macOS is changed in System Settings, so look again whenever the student comes back.
  useEffect(() => {
    refresh();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, [refresh]);

  const allow = (kind: PermissionKind, next: boolean) => {
    const updated = { ...allowed, [kind]: next };
    setAllowed(updated);
    saveAllowed(updated);
    // Turning it on is not enough on its own: macOS has to grant it too.
    if (next && onMac && granted?.[kind] !== 'granted') void desktopBridge!.openPermission(kind);
  };

  return (
    <Page title="Settings" subtitle="What BearRok is connected to, and what its agents are allowed to do on this computer.">
      <div className="grid gap-6">
        <Card className="p-7">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Appearance</h2>
              <p className="mt-1 text-sm text-ink-2">Light, dark, or the same as your computer. Kept on this device.</p>
            </div>
            <ThemePicker />
          </div>
        </Card>

        <Card className="scroll-mt-6 p-7">
          <h2 id="models" ref={connectionsRef} className="scroll-mt-6 text-lg font-semibold tracking-tight">
            Connections
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            Services your agents use. Connect Claude, ChatGPT or Grok first: your agents run on one of them. You can disconnect any of them at any time.
          </p>
          <ul className="mt-6 divide-y divide-line">
            <ModelConnections
              extra={(id) =>
                // In the desktop app a student without a subscription can use an xAI API key instead, kept encrypted on this computer.
                id === 'grok' && ownGrok?.canStoreKey ? (
                  <div className="mt-3 space-y-2">
                    {ownGrok.mode === 'api' ? (
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="text-sm text-ink-2">An xAI API key is stored encrypted on this computer. It is used only while no model above is connected.</p>
                        <ActionButton disabled={grokBusy} onClick={() => void changeGrok(() => desktopBridge!.grok!.disconnect())}>
                          Remove key
                        </ActionButton>
                      </div>
                    ) : (
                      <form
                        className="flex flex-wrap items-center gap-3"
                        onSubmit={(event) => {
                          event.preventDefault();
                          void changeGrok(() => desktopBridge!.grok!.connect({ mode: 'api', key: grokKey }));
                        }}
                      >
                        <input
                          type="password"
                          value={grokKey}
                          onChange={(event) => setGrokKey(event.target.value)}
                          placeholder="Or paste an xAI API key"
                          aria-label="xAI API key"
                          autoComplete="off"
                          className="h-11 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-[15px] text-ink"
                        />
                        <ActionButton type="submit" disabled={grokBusy || grokKey.trim().length < 20}>
                          Save key
                        </ActionButton>
                      </form>
                    )}
                    {ownGrok.error && <p className="text-sm text-sepia">{ownGrok.error}</p>}
                  </div>
                ) : null
              }
            />

            <GoogleConnections />
          </ul>
        </Card>

        <AiLimit />

        <Card className="p-7">
          <h2 className="text-lg font-semibold tracking-tight">On this computer</h2>
          <p className="mt-1 text-sm text-ink-2">
            What agents may do on your Mac. Each one needs two things: the switch here, and the matching permission in macOS System Settings, which only you can
            grant. No agent uses these yet.
          </p>
          {!onMac && (
            <p className="mt-4 rounded-xl bg-brand-soft px-3.5 py-2.5 text-sm text-ink-2">
              These work in the BearRok desktop app on a Mac. Your choices are saved here and apply once you open it.
            </p>
          )}
          <ul className="mt-6 divide-y divide-line">
            {permissionRows.map(({ kind, title, icon, text, pane }) => {
              const os = granted?.[kind];
              return (
                <Row
                  key={kind}
                  icon={icon}
                  title={title}
                  text={text}
                  status={
                    !onMac ? (
                      <Status tone="off">Desktop app only</Status>
                    ) : os === 'granted' ? (
                      allowed[kind] ? <Status tone="on">Allowed</Status> : <Status tone="off">Granted in macOS, switched off here</Status>
                    ) : allowed[kind] ? (
                      <Status tone="warn">Waiting for macOS</Status>
                    ) : (
                      <Status tone="off">Off</Status>
                    )
                  }
                  action={<Switch checked={allowed[kind]} onChange={(next) => allow(kind, next)} label={`Allow ${title.toLowerCase()}`} />}
                >
                  {onMac && os !== 'granted' && allowed[kind] && (
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="min-w-0 flex-1 basis-56 text-sm text-ink-2">
                        In System Settings, open Privacy &amp; Security, then {pane}, and switch BearRok on. macOS may ask you to reopen the app.
                      </p>
                      <ActionButton onClick={() => void desktopBridge!.openPermission(kind)}>Open System Settings</ActionButton>
                    </div>
                  )}
                </Row>
              );
            })}
          </ul>
        </Card>

        <NotifySettings />
        <ShortcutSettings />
        <MoreSettings />
      </div>
    </Page>
  );
}
