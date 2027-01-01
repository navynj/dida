import Link from 'next/link';
import type { ReactNode } from 'react';

import { formatAt, ZONES, type Zone } from '@/lib/admin/zones';

const PAGES = [
  { href: '/admin', label: 'Overview' },
  { href: '/admin/groups', label: 'Groups' },
  { href: '/admin/users', label: 'Users' },
  { href: '/admin/notifications', label: 'Notifications' },
] as const;

/**
 * The dashboard's frame (H71): its own pages, the zone, and where tracked
 * data starts. Plain on purpose; it is a tool, not a surface of the app.
 */
export function AdminFrame({
  path,
  zone,
  trackingStart,
  query = {},
  children,
}: {
  path: string;
  zone: Zone;
  trackingStart: string | null;
  query?: Record<string, string>;
  children: ReactNode;
}) {
  const withZone = (href: string, z: Zone = zone): string =>
    `${href}?${new URLSearchParams({ ...(href === path ? query : {}), tz: z })}`;
  return (
    <div className="text-ink min-h-dvh bg-white px-6 py-6 text-sm">
      <header className="border-gray-light mb-4 flex flex-wrap items-center gap-x-6 gap-y-2 border-b pb-3">
        <span className="font-semibold">Dida admin</span>
        <nav className="flex gap-4">
          {PAGES.map((p) => (
            <Link
              key={p.href}
              href={withZone(p.href)}
              className={p.href === path ? 'font-semibold underline' : 'text-gray'}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        <span className="ml-auto flex gap-3">
          Times in
          {ZONES.map((z) => (
            <Link
              key={z.id}
              href={withZone(path, z.id)}
              className={z.id === zone ? 'font-semibold underline' : 'text-gray'}
            >
              {z.label}
            </Link>
          ))}
        </span>
      </header>
      <p className="bg-gray-pale text-gray mb-6 rounded px-3 py-2">
        Pages, notes, replies, reactions and joins are read from their own timestamps, back to each
        group&apos;s start. App opens, notification sends and taps, and invite link opens are
        recorded only from {formatAt(trackingStart, zone)}; before that they show as zero or —.
        Metadata only: no titles, words or photos are read here.
      </p>
      {children}
    </div>
  );
}

export type ColumnGroup = { label: string; span: number };

/**
 * A plain table. Its groups prop sets small headers over runs of columns (their
 * spans add up to the columns); `rowClass` marks a row, the admin's own.
 */
export function Table({
  head,
  rows,
  groups,
  rowClass,
}: {
  head: string[];
  rows: ReactNode[][];
  groups?: ColumnGroup[];
  rowClass?: (index: number) => string | undefined;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          {groups ? (
            <tr>
              {groups.map((g, i) => (
                <th
                  key={i}
                  colSpan={g.span}
                  className={`text-gray px-2 pt-1 text-xs font-normal tracking-[-0.025em] uppercase ${
                    g.label ? 'border-gray-light border-b' : ''
                  } ${i > 0 ? 'border-gray-light border-l' : ''}`}
                >
                  {g.label}
                </th>
              ))}
            </tr>
          ) : null}
          <tr>
            {head.map((h, j) => (
              <th
                // Grouped tables repeat a label (Strict under Day 3 and Day 7).
                key={`${j}-${h}`}
                className={`border-gray-light border-b px-2 py-1 font-semibold whitespace-nowrap ${
                  groups && groupStarts(groups).has(j) ? 'border-l' : ''
                }`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className={rowClass?.(i) ?? 'odd:bg-gray-pale'}>
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={`px-2 py-1 whitespace-nowrap ${
                    groups && groupStarts(groups).has(j) ? 'border-gray-light border-l' : ''
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? <p className="text-gray px-2 py-3">Nothing yet.</p> : null}
    </div>
  );
}

/** The first column of each group after the first: where a divider goes. */
function groupStarts(groups: ColumnGroup[]): Set<number> {
  const starts = new Set<number>();
  let at = 0;
  for (const [i, g] of groups.entries()) {
    if (i > 0) starts.add(at);
    at += g.span;
  }
  return starts;
}

export function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: ReactNode;
}) {
  return (
    <section className="mb-8">
      <h2 className="mb-1 text-base font-semibold">{title}</h2>
      {note ? <p className="text-gray mb-2">{note}</p> : null}
      {children}
    </section>
  );
}
