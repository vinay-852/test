import { Users } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import type { RequesterContextDto } from '@approveit/shared';
import { Card } from '@/components/ui/card';

const short = (iso: string) => {
  try {
    return format(parseISO(iso), 'd MMM');
  } catch {
    return iso;
  }
};

const Stat = ({ value, label }: { value: string; label: string }) => (
  <div className="rounded-lg bg-surface-100 px-2 py-2.5 text-center">
    <div className="text-h3 font-extrabold text-ink">{value}</div>
    <div className="text-label text-faint">{label}</div>
  </div>
);

/** The "Requester context" cards from the approver detail page. */
export function RequesterContext({ context }: { context: RequesterContextDto }) {
  return (
    <Card>
      <h2 className="mb-2.5 text-title font-semibold text-ink">Requester context</h2>
      <div className="grid grid-cols-3 gap-2">
        <Stat value={`${context.availableLeaveDays} d`} label="Available" />
        <Stat value={String(context.approvedThisYear)} label="Approved this year" />
        <Stat value={String(context.rejectedThisYear)} label="Rejected" />
      </div>

      {context.teamLeaveConflicts.length > 0 ? (
        <ul className="mt-2.5 grid gap-1">
          {context.teamLeaveConflicts.map((conflict) => (
            <li
              key={`${conflict.name}-${conflict.from}`}
              className="flex items-start gap-1.5 rounded-md border border-pending/30 bg-pending-soft px-2.5 py-1.5 text-small text-ink-2"
            >
              <Users className="mt-0.5 size-3.5 shrink-0 text-pending" aria-hidden="true" />
              <span>
                {conflict.name} is also off on {short(conflict.from)} – {short(conflict.to)}.
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}
