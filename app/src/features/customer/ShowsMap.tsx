import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, PROVIDER_GOOGLE, type Region } from 'react-native-maps';

import { MapMarker, Text } from '@/components/ui';
import { formatINR } from '@/lib/format';
import { colors } from '@/lib/theme';
import type { Show } from '@/lib/types';

import { MAP_STYLE } from './mapStyle';

type Cluster = { key: string; lat: number; lng: number; shows: Show[] };

/** Grid clustering: shows whose venues fall in the same screen cell merge. */
function cluster(shows: Show[], region: Region): Cluster[] {
  const cell = Math.max(region.latitudeDelta / 7, 0.0004);
  const buckets = new Map<string, Show[]>();
  for (const s of shows) {
    const k = `${Math.floor(s.venue.lat / cell)}:${Math.floor(s.venue.lng / cell)}`;
    buckets.set(k, [...(buckets.get(k) ?? []), s]);
  }
  return [...buckets.entries()].map(([key, list]) => ({
    key,
    shows: list,
    lat: list.reduce((a, s) => a + s.venue.lat, 0) / list.length,
    lng: list.reduce((a, s) => a + s.venue.lng, 0) / list.length,
  }));
}

type Props = {
  shows: Show[];
  center: { lat: number; lng: number };
  showsUserLocation?: boolean;
  selectedVenueId?: string | null;
  onSelect: (shows: Show[]) => void;
};

/** Map of upcoming shows with brass art-form markers and clustering. */
export function ShowsMap({ shows, center, showsUserLocation, selectedVenueId, onSelect }: Props) {
  const ref = useRef<ComponentRef<typeof MapView>>(null);
  const [region, setRegion] = useState<Region>({
    latitude: center.lat,
    longitude: center.lng,
    latitudeDelta: 0.5,
    longitudeDelta: 0.5,
  });
  const clusters = useMemo(() => cluster(shows, region), [shows, region]);

  return (
    <MapView
      ref={ref}
      provider={PROVIDER_GOOGLE}
      style={StyleSheet.absoluteFill}
      initialRegion={region}
      customMapStyle={MAP_STYLE}
      onRegionChangeComplete={setRegion}
      showsUserLocation={showsUserLocation}
      showsMyLocationButton={false}
      toolbarEnabled={false}
      moveOnMarkerPress={false}>
      {clusters.map((c) => {
        const venues = new Set(c.shows.map((s) => s.venue.id));
        if (venues.size > 1) {
          return (
            <Marker
              key={`c-${c.key}-${c.shows.length}`}
              coordinate={{ latitude: c.lat, longitude: c.lng }}
              onPress={() =>
                ref.current?.animateToRegion(
                  {
                    latitude: c.lat,
                    longitude: c.lng,
                    latitudeDelta: region.latitudeDelta / 3,
                    longitudeDelta: region.longitudeDelta / 3,
                  },
                  350,
                )
              }>
              <View style={styles.cluster}>
                <Text variant="title" color="ink">
                  {c.shows.length}
                </Text>
              </View>
            </Marker>
          );
        }
        // One venue (possibly several shows there): a single art-form marker.
        const first = c.shows[0];
        const selected = first.venue.id === selectedVenueId;
        const minPrice = Math.min(...c.shows.map((s) => s.effective_price));
        return (
          <VenueMarker
            key={`v-${first.venue.id}-${selected ? 1 : 0}-${c.shows.length}`}
            show={first}
            selected={selected}
            label={
              c.shows.length > 1
                ? `${c.shows.length} · ${formatINR(minPrice)}`
                : formatINR(minPrice)
            }
            deal={c.shows.some((s) => s.deal_active)}
            onPress={() => onSelect(c.shows)}
          />
        );
      })}
    </MapView>
  );
}

function VenueMarker({
  show,
  selected,
  label,
  deal,
  onPress,
}: {
  show: Show;
  selected: boolean;
  label: string;
  deal: boolean;
  onPress: () => void;
}) {
  // Android rasterises custom markers: track changes briefly so the SVG paints, then freeze.
  const [tracking, setTracking] = useState(true);
  return (
    <Marker
      coordinate={{ latitude: show.venue.lat, longitude: show.venue.lng }}
      anchor={{ x: 0.5, y: 1 }}
      tracksViewChanges={tracking}
      onPress={onPress}>
      <View onLayout={() => setTimeout(() => setTracking(false), 700)}>
        <MapMarker artForm={show.art_form_icon} selected={selected} deal={deal} label={label} />
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  cluster: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.turmeric,
    borderWidth: 3,
    borderColor: colors.paper,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
