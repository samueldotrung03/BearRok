import { PanelLeft } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { GlassButton } from '@/components/liquid-glass';
import { BrandMark } from './Brand.tsx';
import { toggleDock, usePhoneWidth } from './Dock.tsx';
import { DataBadge } from '../state/live.tsx';
import { ProfileMenu } from './ProfileMenu.tsx';

function Brand() {
  return (
    <Link to="/" className="page-brand flex items-center gap-2.5 text-ink">
      <BrandMark />
      <span className="text-[19px] font-bold tracking-tight">BearRok</span>
    </Link>
  );
}

/** Page frame: a quiet header, then the work. The scene stays behind the glass controls. */
export function Page({
  title,
  subtitle,
  aside,
  children,
}: {
  title: string;
  subtitle: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  const phone = usePhoneWidth();
  return (
    <div className="page-outer relative min-h-dvh pb-28 sm:pb-16">
      <div className="relative mx-auto max-w-6xl px-4 sm:px-8">
        <header className="page-header flex items-center justify-between gap-3 py-4">
          <div className="flex items-center gap-3">
            {phone ? null : (
              <GlassButton
                size="md"
                onClick={toggleDock}
                className="!size-10 !px-0"
                aria-label="Pin or unpin the navigation dock"
                title="Pin the dock open, or move your pointer to the left edge"
                icon={<PanelLeft aria-hidden="true" />}
                iconPosition="start"
              >
                <span className="sr-only">Navigation</span>
              </GlassButton>
            )}
            <Brand />
          </div>
          <div className="page-header-tools flex items-center gap-2">
            <DataBadge />
            <div id="assistant-slot" className="contents" />
            <ProfileMenu />
          </div>
        </header>

        <div className="flex flex-col gap-4 pt-2 pb-6 md:flex-row md:items-end md:justify-between">
          <div className="max-w-2xl text-ink">
            <h1 className="text-[1.75rem] leading-tight font-semibold tracking-tight sm:text-[2rem]">{title}</h1>
            <p className="mt-1.5 max-w-xl text-[15px] leading-snug text-ink-2">{subtitle}</p>
          </div>
          {aside}
        </div>

        <main>{children}</main>
      </div>
    </div>
  );
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-2xl border border-line bg-surface shadow-card ${className}`}>{children}</div>;
}

export function StatusPill({ children }: { children: ReactNode }) {
  return (
    <div className="flex w-fit items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-2 text-sm font-medium text-ink shadow-card">
      <span className="live-dot size-2 rounded-full bg-sepia" aria-hidden="true" />
      {children}
    </div>
  );
}
