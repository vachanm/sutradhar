import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { BottomSheet, Button, Chip, Text } from '@/components/ui';
import { PLACES, useLocationStore, type PlaceKey } from '@/lib/location';
import { spacing } from '@/lib/theme';

export function LocationSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { source, place, setPlace, enableGps } = useLocationStore();
  const [busy, setBusy] = useState(false);
  const [denied, setDenied] = useState(false);
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t('location.title')}</Text>
      <Text variant="body" color="body">
        {t('onboarding.locationBody')}
      </Text>
      <Button
        label={t('location.useGps')}
        icon="crosshairs-gps"
        variant={source === 'gps' ? 'ink' : 'secondary'}
        fullWidth
        loading={busy}
        onPress={async () => {
          setBusy(true);
          const ok = await enableGps();
          setBusy(false);
          setDenied(!ok);
          if (ok) onClose();
        }}
      />
      {denied && (
        <Text variant="caption" color="error">
          {t('location.denied')}
        </Text>
      )}
      <Text variant="eyebrow" color="vermilion">
        {t('onboarding.choosePlace')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {(Object.keys(PLACES) as PlaceKey[]).map((k) => (
          <Chip
            key={k}
            label={PLACES[k].name}
            icon="map-marker-outline"
            selected={source === 'place' && place === k}
            onPress={() => {
              setPlace(k);
              onClose();
            }}
          />
        ))}
      </View>
    </BottomSheet>
  );
}
