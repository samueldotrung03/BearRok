import {
  Brain,
  Briefcase,
  ChartLine,
  Code,
  Cog,
  Compass,
  Database,
  FlaskConical,
  GraduationCap,
  Landmark,
  Megaphone,
  Newspaper,
  PenTool,
  Stethoscope,
  type LucideIcon,
} from 'lucide-react';
import { matchMeta } from '../meta.ts';
import type { PathMatch } from '../../lib/discover/match.ts';
import { useCountUp } from './motion.ts';

/** Two tones in the lapis and sepia family, stable for a path, so the marks stay easy to tell apart. */
function markTone(pathId: string): 'lapis' | 'sepia' {
  let n = 0;
  for (const c of pathId) n += c.charCodeAt(0);
  return n % 2 === 0 ? 'lapis' : 'sepia';
}

const icons: Record<string, LucideIcon> = {
  'path-swe': Code,
  'path-ml': Brain,
  'path-data': Database,
  'path-pm': Compass,
  'path-health': Stethoscope,
  'path-research': FlaskConical,
  'path-finance': ChartLine,
  'path-consulting': Briefcase,
  'path-marketing': Megaphone,
  'path-policy': Landmark,
  'path-design': PenTool,
  'path-education': GraduationCap,
  'path-media': Newspaper,
  'path-mecheng': Cog,
};

/** A small tile in lapis or sepia. The icon is what tells the paths apart. `hue` stays on the props so callers keep their data. */
export function PathMark({ pathId, size = 'md' }: { pathId: string; hue?: string; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = icons[pathId] ?? Compass;
  return (
    <span className={`dc-mark dc-mark-${size} is-${markTone(pathId)}`} aria-hidden="true">
      <Icon strokeWidth={2} />
    </span>
  );
}

/** The match percentage in the display serif, counting to its new value when it changes. */
export function Percent({ value, className = '' }: { value: number; className?: string }) {
  const shown = useCountUp(value);
  return (
    <span className={`dc-percent ${className}`}>
      {shown}
      <span className="dc-percent-sign">%</span>
    </span>
  );
}

export function LevelPill({ match }: { match: PathMatch }) {
  const meta = matchMeta[match.level];
  return <span className={`dc-level is-${match.level}`}>{meta.label}</span>;
}
