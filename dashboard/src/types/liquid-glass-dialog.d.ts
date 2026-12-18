// Declaration stand-in for glass-dialog.tsx. The kit file is not edited and is excluded from
// declaration emit: GlassDialogTitle and GlassDialogDescription name a local binding in their
// public props, which TypeScript cannot write into a .d.ts (TS4078). Vite still bundles the
// real source. These signatures match the kit's exports.
import type { ComponentProps, HTMLAttributes, ReactNode } from 'react';
import type { AlertDialogProps } from '@ui-sdk/react/alert-dialog';
import type { DialogClose, DialogContent, DialogDescription, DialogProps, DialogTitle, DialogTrigger } from '@ui-sdk/react/dialog';
import type { GlassButtonProps } from '@/components/liquid-glass/glass-button';
import type { GlassCardProps } from '@/components/liquid-glass/glass-card';

export { createAlertDialogController, createConfirm } from '@ui-sdk/react/alert-dialog';
export { createDialogController } from '@ui-sdk/react/dialog';

export type GlassDialogProps = (Omit<DialogProps, 'presentation'> & { alert?: false }) | (AlertDialogProps & { alert: true });

export type GlassDialogTriggerProps = {
  children?: ReactNode;
  asChild?: boolean;
  className?: string;
} & Pick<GlassButtonProps, 'material' | 'size' | 'icon' | 'iconPosition' | 'tint' | 'pull'> &
  Omit<ComponentProps<typeof DialogTrigger>, 'children' | 'className' | 'render'>;

export type GlassDialogContentProps = {
  children?: ReactNode;
  className?: string;
  dim?: number;
  tint?: number;
  blur?: number;
} & Pick<GlassCardProps, 'optics'> &
  Omit<ComponentProps<typeof DialogContent>, 'children' | 'className' | 'render'>;

export type GlassDialogCloseProps = {
  variant?: 'quiet' | 'solid' | 'destructive';
  className?: string;
} & Omit<ComponentProps<typeof DialogClose>, 'className' | 'render'>;

export function GlassDialog(props: GlassDialogProps): ReactNode;
export function GlassDialogTrigger(props: GlassDialogTriggerProps): ReactNode;
export function GlassDialogContent(props: GlassDialogContentProps): ReactNode;
export function GlassDialogIcon(props: { className?: string } & Omit<HTMLAttributes<HTMLDivElement>, 'className'>): ReactNode;
export function GlassDialogTitle(props: { className?: string } & Omit<ComponentProps<typeof DialogTitle>, 'className' | 'render'>): ReactNode;
export function GlassDialogDescription(props: { className?: string } & Omit<ComponentProps<typeof DialogDescription>, 'className' | 'render'>): ReactNode;
export function GlassDialogFooter(
  props: { className?: string; stack?: boolean; children?: ReactNode } & Omit<HTMLAttributes<HTMLDivElement>, 'className'>,
): ReactNode;
export function GlassDialogClose(props: GlassDialogCloseProps): ReactNode;
export default function GlassDialog(props: GlassDialogProps): ReactNode;
