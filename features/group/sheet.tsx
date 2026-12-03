'use client';

import type { ReactNode } from 'react';

import { SheetFrame } from '@/features/page-sheet/sheet-frame';

/**
 * A group's bottom sheet (H23): white, rising over the dimmed water, as the
 * post sheet does. The switcher, the members, leaving, the invite link and
 * the group's categories all use it. Sized as every bottom sheet is: never the
 * whole screen, shrinking with the keyboard (sheet-frame).
 */
export function GroupSheet({
  label,
  onClose,
  children,
}: {
  label: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <SheetFrame
      label={label}
      onClose={onClose}
      data={{ 'data-group-sheet': label }}
      className="surface"
      bodyClassName="px-6 pt-7"
    >
      {children}
    </SheetFrame>
  );
}

/** A sheet's heading: what it is, in blue. */
export function SheetTitle({ children }: { children: ReactNode }) {
  return <h2 className="text-main-900 mb-5 text-xl font-semibold">{children}</h2>;
}
