import { GroundSkeleton } from '@/features/home/ground-skeleton';

/** A group before its data (review): the ground's frame. Grouped so the group's settings, category and page routes keep their own. */
export default function GroupLoading() {
  return <GroundSkeleton here="group" />;
}
