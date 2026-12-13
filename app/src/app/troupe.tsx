import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  Button,
  Card,
  Icon,
  IconButton,
  Skeleton,
  Text,
  TextField,
  useToast,
} from '@/components/ui';
import { ArtistScreen } from '@/features/artist/ArtistScreen';
import { api } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { useMyArtist } from '@/lib/queries';
import { colors, spacing } from '@/lib/theme';
import type { ArtistProfile } from '@/lib/types';

type Row = { key: string; name: string; share: string };

export default function Troupe() {
  const { t } = useTranslation();
  const artist = useMyArtist();
  return (
    <ArtistScreen title={t('earnings.split')} readAloud={t('troupe.intro')}>
      {artist.data ? <TroupeForm members={artist.data.members} /> : <Skeleton height={300} />}
    </ArtistScreen>
  );
}

let nextKey = 0;
function TroupeForm({ members }: { members: ArtistProfile['members'] }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  const [rows, setRows] = useState<Row[]>(
    members.map((m) => ({ key: String(nextKey++), name: m.name, share: String(m.share_percent) })),
  );
  const [busy, setBusy] = useState(false);
  const total = Math.round(rows.reduce((a, r) => a + (Number(r.share) || 0), 0) * 100) / 100;
  const ok = total === 100 && rows.every((r) => r.name.trim());
  const set = (key: string, p: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));

  const equal = () => {
    const n = rows.length;
    const base = Math.floor((100 / n) * 100) / 100;
    const last = Math.round((100 - base * (n - 1)) * 100) / 100;
    setRows((rs) => rs.map((r, i) => ({ ...r, share: String(i === n - 1 ? last : base) })));
    haptic.tap();
  };

  const save = async () => {
    setBusy(true);
    try {
      await api('/me/troupe', {
        method: 'PUT',
        body: {
          members: rows.map((r) => ({ name: r.name.trim(), share_percent: Number(r.share) })),
        },
      });
      haptic.confirm();
      qc.invalidateQueries({ queryKey: ['me-artist'] });
      toast.show({ message: t('troupe.saved'), icon: 'check-circle' });
      router.back();
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
      <Text variant="body" color="body">
        {t('troupe.intro')}
      </Text>
      {rows.map((r) => (
        <Card key={r.key}>
          <View style={styles.row}>
            <View style={{ flex: 2 }}>
              <TextField
                label={t('troupe.name')}
                value={r.name}
                onChangeText={(v) => set(r.key, { name: v })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <TextField
                label="%"
                value={r.share}
                onChangeText={(v) => set(r.key, { share: v.replace(/[^\d.]/g, '').slice(0, 6) })}
                keyboardType="decimal-pad"
              />
            </View>
            <IconButton
              icon="trash-can-outline"
              accessibilityLabel={t('troupe.remove')}
              variant="plain"
              disabled={rows.length <= 1}
              onPress={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
            />
          </View>
        </Card>
      ))}
      <View style={styles.row}>
        <Button
          label={t('troupe.add')}
          icon="account-plus"
          variant="secondary"
          style={{ flex: 1 }}
          fullWidth
          onPress={() => setRows((rs) => [...rs, { key: String(nextKey++), name: '', share: '0' }])}
        />
        <Button
          label={t('troupe.equal')}
          icon="equal"
          variant="secondary"
          style={{ flex: 1 }}
          fullWidth
          onPress={equal}
        />
      </View>
      <View style={[styles.total, { borderColor: ok ? colors.success : colors.error }]}>
        <Icon
          name={total === 100 ? 'check-circle' : 'alert-circle'}
          size={24}
          color={total === 100 ? 'success' : 'error'}
        />
        <Text variant="title" color={total === 100 ? 'success' : 'error'}>
          {t('troupe.total', { total })}
        </Text>
      </View>
      <Button
        label={t('troupe.save')}
        icon="content-save"
        size="lg"
        fullWidth
        disabled={!ok}
        loading={busy}
        onPress={save}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  total: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    borderWidth: 2,
    borderRadius: 14,
    justifyContent: 'center',
  },
});
