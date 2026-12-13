import type { BadgeKind } from '@/components/ui';
import type { InboxItem } from '@/lib/types';

/** One clear word for where a request stands (never colour alone). */
export function statusOf(r: InboxItem): { kind: BadgeKind; key: string } {
  if (r.contract_status === 'draft') return { kind: 'warning', key: 'inbox.toSign' };
  if (r.contract_status === 'artist_signed')
    return { kind: 'neutral', key: 'inbox.organiserSigning' };
  if (r.contract_status === 'cancelled')
    return { kind: 'neutral', key: 'contract.status.cancelled' };
  if (r.amount_due > 0) return { kind: 'warning', key: 'inbox.moneyDue' };
  if (r.contract_status === 'signed' || r.contract_status === 'completed')
    return { kind: 'success', key: 'contract.status.signed' };
  if (r.my_status === 'quoted') return { kind: 'neutral', key: 'inbox.quoted' };
  if (r.my_status === 'declined') return { kind: 'neutral', key: 'inbox.declined' };
  return { kind: 'deal', key: 'inbox.new' };
}
