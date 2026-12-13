import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmActionCard, useToast } from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import type { PendingAction } from '@/lib/types';
import { useSpeaker } from '@/lib/voice';

/** An agent approval: plain summary, read aloud, big Yes / No. */
export function ApprovalCard({
  action,
  onDecided,
}: {
  action: PendingAction;
  onDecided?: (a: PendingAction) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  const speaker = useSpeaker();
  const [state, setState] = useState(action);
  const [busy, setBusy] = useState(false);

  const decide = async (approve: boolean) => {
    setBusy(true);
    try {
      const out = await apiPost<PendingAction>(`/agent/actions/${state.id}/decide`, {
        approve,
        language: currentLanguage(),
      });
      setState(out);
      if (out.status === 'executed') haptic.confirm();
      if (out.status === 'failed') toast.show({ message: t('errors.generic'), icon: 'alert' });
      onDecided?.(out);
      qc.invalidateQueries();
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  const status =
    state.status === 'waiting'
      ? 'waiting'
      : state.status === 'executed' || state.status === 'approved'
        ? 'approved'
        : 'rejected';
  return (
    <ConfirmActionCard
      title={state.summary}
      rows={state.rows.map((r) => ({ label: t(r.key), value: r.value }))}
      amount={state.amount ?? undefined}
      requiresOtp={state.requires_otp}
      status={status}
      busy={busy}
      onReadAloud={() => speaker.toggle(state.summary)}
      readAloudState={speaker.state}
      onYes={() => decide(true)}
      onNo={() => decide(false)}
    />
  );
}
