import Link from 'next/link';
import { notFound } from 'next/navigation';

import { AdminFrame, Section, Table } from '@/features/admin/admin-frame';
import { LastWrite } from '@/features/admin/last-write';
import { LOCKED_ON_GROUP_PAGES } from '@/features/admin/notes';
import { ActivityCharts } from '@/features/admin/activity-charts';
import { groupChart } from '@/lib/admin/daily';
import { requireAdmin } from '@/lib/admin/access';
import { memberRows, withOwnersJoined } from '@/lib/admin/metrics';
import * as read from '@/lib/admin/queries';
import { formatAt, formatDuration, formatRate, zoneOf } from '@/lib/admin/zones';
import { isUuid } from '@/lib/short-id';

/** /admin/groups/[id]: one group's people, day by day, and each one's numbers (H71). */
export default async function AdminGroup({
  params,
  searchParams,
}: PageProps<'/admin/groups/[id]'>) {
  const { db, id: adminId } = await requireAdmin();
  const { id } = await params;
  const zone = zoneOf((await searchParams).tz);
  if (!isUuid(id)) notFound();
  const [now, start, groups, readPeople, events] = await Promise.all([
    read.readAt(),
    read.trackingStart(db),
    read.groups(db),
    read.people(db, id),
    read.events(db, id),
  ]);
  const group = groups.find((p) => p.group_id === id);
  if (!group) notFound();
  const people = withOwnersJoined(readPeople, groups);
  const opens = people.length
    ? await read.opens(
        db,
        people.map((p) => p.user_id),
      )
    : [];
  // Members first, by join; then whoever opened a link and never joined.
  const ordered = [...people].sort(
    (a, b) =>
      (a.joined_at ? 0 : 1) - (b.joined_at ? 0 : 1) ||
      (a.joined_at ?? a.invited_at ?? '').localeCompare(b.joined_at ?? b.invited_at ?? ''),
  );
  const rows = memberRows(ordered, events, opens);
  // Counts only reach the browser: names, colours and per-day numbers.
  const chart = groupChart({
    people: ordered,
    events,
    opens,
    groupCreated: group.created_at,
    trackingStart: start,
    now,
    zone,
    adminId,
  });

  return (
    <AdminFrame path={`/admin/groups/${id}`} zone={zone} trackingStart={start}>
      <h1 className="mb-4 text-lg font-semibold">{group.name}</h1>
      <p className="mb-1 text-gray-500">
        Created {formatAt(group.created_at, zone)} · {group.group_id}
      </p>
      <p className="mb-6 text-gray-500">{LOCKED_ON_GROUP_PAGES}</p>

      <Section
        title="Activity"
        note="Each line is one member's actions in this group per day: pages, notes, replies and reactions together. Days before someone joined are blank. App opens are not tied to a group, so they sit in their own rows under the axis. Hover a day for the breakdown."
      >
        <ActivityCharts data={chart} />
      </Section>

      <Section
        title="Members"
        note="Counts are this group's. Photo page: one where its maker added a photo. Opens are across all groups; influenced: a direct open within 30 minutes of a push that was not tapped. Last write is tinted when it is more than 3 days old."
      >
        <Table
          groups={[
            { label: '', span: 2 },
            { label: 'Timing', span: 4 },
            { label: 'Writing', span: 5 },
            { label: 'Opens', span: 3 },
          ]}
          head={[
            'Member',
            'Status',
            'Joined',
            'Last seen',
            'Last write',
            'Join → first page',
            'Page',
            'Note',
            'Reply',
            'Reaction',
            'Photo / text',
            'Notification',
            'Direct',
            'Influenced',
          ]}
          // My own row, quietly, so it can be skipped.
          rowClass={(i) =>
            rows[i].person.user_id === adminId ? 'bg-gray-100 text-gray-500' : undefined
          }
          rows={rows.map((r) => {
            const pages = r.photoPages + r.textPages;
            return [
              <span key="name">
                <Link className="underline" href={`/admin/users/${r.person.user_id}?tz=${zone}`}>
                  {r.person.display_name}
                </Link>
                {r.person.user_id === adminId ? ' (you)' : ''}
                {r.person.is_owner ? (
                  <span className="ml-1.5 rounded border border-gray-200 px-1 text-[10px] text-gray-500">
                    owner
                  </span>
                ) : null}
              </span>,
              !r.person.joined_at ? 'opened invite' : r.person.left_at ? 'left' : 'member',
              formatAt(r.person.joined_at, zone),
              formatAt(r.lastSeen, zone),
              <LastWrite key="last-write" at={r.lastWrite} now={now} zone={zone} />,
              formatDuration(r.joinToFirstPage),
              String(r.counts.page),
              String(r.counts.note),
              String(r.counts.reply),
              String(r.counts.reaction),
              `${r.photoPages} / ${r.textPages} (${formatRate(pages ? r.photoPages / pages : null)} photo)`,
              String(r.opens.notification),
              String(r.opens.direct),
              String(r.opens.influenced),
            ];
          })}
        />
      </Section>
    </AdminFrame>
  );
}
