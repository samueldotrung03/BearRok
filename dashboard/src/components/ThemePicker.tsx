// The light / dark choice, shown on the sign-in pages and in Settings.
import { GlassTabs } from '@/components/liquid-glass';
import { themeChoices, useTheme, type ThemeChoice } from '../lib/theme.ts';
import { usePhoneWidth } from './Dock.tsx';

export function ThemePicker({ compact = false }: { compact?: boolean }) {
  const { choice, set } = useTheme();
  const phone = usePhoneWidth();
  return (
    <GlassTabs
      aria-label="Appearance"
      size="lg"
      value={choice}
      onValueChange={(value) => set(value as ThemeChoice)}
      options={themeChoices.map(({ id, label }) => ({ value: id, label, 'aria-label': compact ? label : undefined }))}
      className={phone ? '[&_button]:min-h-11' : ''}
    />
  );
}
