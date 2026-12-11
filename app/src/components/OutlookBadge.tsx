/* LOOKOUT — OutlookBadge (Fase 3).
 *
 * Badge di stato compatibilità Outlook usato nella topbar. Il testo resta
 * "Outlook" per gli stati neutri/default e dirty, mentre safe/partial/unsafe
 * mostrano la label esplicita.
 */

export type OutlookStatus = 'default' | 'dirty' | 'safe' | 'partial' | 'unsafe';

export interface OutlookBadgeProps {
  status?: OutlookStatus;
}

const STATUS_LABELS: Record<OutlookStatus, string> = {
  default: 'Outlook',
  dirty: 'Outlook',
  safe: 'SAFE',
  partial: 'PARTIAL',
  unsafe: 'UNSAFE',
};

export function OutlookBadge({ status = 'default' }: OutlookBadgeProps) {
  return (
    <span
      className="lookout-badge"
      data-status={status}
      role="status"
      aria-label="Compatibilità Outlook"
    >
      {STATUS_LABELS[status]}
    </span>
  );
}
