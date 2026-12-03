import Link from 'next/link';

import { AdminFrame, Section, Table } from '@/features/admin/admin-frame';
import { requireAdmin } from '@/lib/admin/access';
import { groupSummaries } from '@/lib/admin/metrics';
import * as read from '@/lib/admin/queries';
import { formatAt, zoneOf } from '@/lib/admin/zones';

/** /admin/groups: every group, mine or not, by last activity (H71). */
export default async function AdminGroups({ searchParams }: PageProps<'/admin/groups'>) {
  const { db, id } = await requireAdmin();
  const params = await searchParams;
  const zone = zoneOf(params.tz);
  const notIn = params.notin === '1';
  const [now, start, groups, people, events, visits] = await Promise.all([
    read.readAt(),
    read.trackingStart(db),
    read.groups(db),
    read.people(db),
    read.events(db),
    read.linkVisits(db),
  ]);
  const all = groupSummaries(groups, people, events, visits, id, now);
  const shown = notIn ? all.filter((s) => !s.adminIsMember) : all;

  return (
    <AdminFrame
      path="/admin/groups"
      zone={zone}
      trackingStart={start}
      query={notIn ? { notin: '1' } : {}}
    >
      <Section
        title={`Groups (${shown.length} of ${all.length})`}
        note="Sorted by last activity by others: anyone but you. Status is active when someone else wrote in the last 3 days."
      >
        <p className="mb-3 flex gap-4">
          <Link
            href={`/admin/groups?tz=${zone}`}
            className={notIn ? 'text-gray-500' : 'font-semibold underline'}
          >
            All groups
          </Link>
          <Link
            href={`/admin/groups?tz=${zone}&notin=1`}
            className={notIn ? 'font-semibold underline' : 'text-gray-500'}
          >
            Groups I&apos;m not in
          </Link>
        </p>
        <Table
          head={[
            'Group',
            'Members',
            'Created',
            'Pages',
            'Notes',
            'Replies',
            'Reactions',
            'Status',
            'Last activity by others',
            'Last activity (all)',
            'I am a member',
          ]}
          rows={shown.map((s) => [
            <Link
              key={s.group.group_id}
              className="underline"
              href={`/admin/groups/${s.group.group_id}?tz=${zone}`}
            >
              {s.group.name}
            </Link>,
            String(s.members),
            formatAt(s.group.created_at, zone),
            String(s.counts.page),
            String(s.counts.note),
            String(s.counts.reply),
            String(s.counts.reaction),
            s.active ? 'active' : 'inactive',
            formatAt(s.lastOthersActivity, zone),
            <span key="all" className="text-gray-500">
              {formatAt(s.lastActivity, zone)}
            </span>,
            s.adminIsMember ? 'yes' : 'no',
          ])}
        />
      </Section>
    </AdminFrame>
  );
}
