import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import MapView, { PROVIDER_GOOGLE } from 'react-native-maps';

import { PressableScale } from '@/components/motion';
import { BottomSheet, Button, Chip, Icon, MapMarker, Text, TextField } from '@/components/ui';
import { MAP_STYLE } from '@/features/customer/mapStyle';
import { apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import type { Coords } from '@/lib/location';
import { useVenues } from '@/lib/queries';
import { colors, radius, spacing } from '@/lib/theme';
import type { Venue } from '@/lib/types';

const TYPES = [
  'theatre',
  'hall',
  'homestay',
  'temple_ground',
  'school',
  'outdoor',
  'workshop',
] as const;

type Props = { at: Coords; value?: Venue; onChange: (v: Venue) => void };

/** Nearby venues as a list; add a new one by dropping a pin. */
export function VenuePicker({ at, value, onChange }: Props) {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const venues = useVenues(at, q.trim().length >= 2 ? q.trim() : undefined);

  return (
    <View style={{ gap: spacing.md }}>
      <TextField label={t('host.searchVenue')} value={q} onChangeText={setQ} icon="magnify" />
      {(venues.data ?? []).slice(0, 12).map((v) => {
        const on = v.id === value?.id;
        return (
          <PressableScale
            key={v.id}
            onPress={() => {
              haptic.tap();
              onChange(v);
            }}
            accessibilityRole="radio"
            accessibilityState={{ selected: on }}
            style={[styles.row, on && styles.rowOn]}>
            <Icon name="map-marker" size={28} color={on ? 'vermilion' : 'brass'} />
            <View style={{ flex: 1 }}>
              <Text variant="title" numberOfLines={1}>
                {v.name}
              </Text>
              <Text variant="caption" color="body" numberOfLines={1}>
                {[
                  v.area,
                  v.capacity ? t('host.capacity', { count: v.capacity }) : null,
                  v.distance_km != null ? t('show.km', { km: v.distance_km }) : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </Text>
            </View>
            {on && <Icon name="check-circle" size={28} color="vermilion" />}
          </PressableScale>
        );
      })}
      <Button
        label={t('host.addVenue')}
        icon="map-marker-plus"
        variant="secondary"
        size="lg"
        fullWidth
        onPress={() => setAdding(true)}
      />
      <AddVenueSheet
        visible={adding}
        at={value ? { lat: value.lat, lng: value.lng } : at}
        onClose={() => setAdding(false)}
        onCreated={(v) => {
          setAdding(false);
          onChange(v);
        }}
      />
    </View>
  );
}

function AddVenueSheet({
  visible,
  at,
  onClose,
  onCreated,
}: {
  visible: boolean;
  at: Coords;
  onClose: () => void;
  onCreated: (v: Venue) => void;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [center, setCenter] = useState<Coords>(at);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  const [type, setType] = useState<(typeof TYPES)[number]>('hall');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const v = await apiPost<Venue>('/venues', {
        name: name.trim(),
        lat: center.lat,
        lng: center.lng,
        capacity: capacity ? Number(capacity) : undefined,
        type,
      });
      qc.invalidateQueries({ queryKey: ['venues'] });
      haptic.confirm();
      setName('');
      setCapacity('');
      onCreated({ ...v, distance_km: null });
    } catch (e) {
      setError(friendlyError(e, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Text variant="h2">{t('host.addVenue')}</Text>
      <Text variant="caption" color="body">
        {t('host.dropPin')}
      </Text>
      {visible && (
        <View style={styles.map}>
          <MapView
            provider={PROVIDER_GOOGLE}
            style={StyleSheet.absoluteFill}
            customMapStyle={MAP_STYLE}
            initialRegion={{
              latitude: at.lat,
              longitude: at.lng,
              latitudeDelta: 0.02,
              longitudeDelta: 0.02,
            }}
            onRegionChangeComplete={(r) => setCenter({ lat: r.latitude, lng: r.longitude })}
            toolbarEnabled={false}
          />
          <View pointerEvents="none" style={styles.pin}>
            <MapMarker artForm="theatre" selected />
          </View>
        </View>
      )}
      <TextField label={t('host.venueName')} value={name} onChangeText={setName} />
      <TextField
        label={t('host.venueCapacity')}
        value={capacity}
        onChangeText={(v) => setCapacity(v.replace(/\D/g, '').slice(0, 5))}
        keyboardType="number-pad"
      />
      <View style={styles.wrap}>
        {TYPES.map((ty) => (
          <Chip
            key={ty}
            label={t(`venueType.${ty}`)}
            selected={type === ty}
            onPress={() => setType(ty)}
          />
        ))}
      </View>
      {error && (
        <Text variant="caption" color="error">
          {error}
        </Text>
      )}
      <Button
        label={t('host.saveVenue')}
        icon="check"
        size="lg"
        fullWidth
        disabled={name.trim().length < 2}
        loading={busy}
        onPress={save}
      />
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 72,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
  },
  rowOn: { borderColor: colors.vermilion, borderWidth: 2, backgroundColor: colors.vermilionTint },
  map: {
    height: 220,
    borderRadius: radius.md,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  pin: { position: 'absolute', left: '50%', top: '50%', marginLeft: -26, marginTop: -70 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
