import type { ImageSource } from 'expo-image';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { BrassShield } from '@/components/motifs';
import { spacing } from '@/lib/theme';

import { Avatar } from './Avatar';
import { Button } from './Button';
import { Card } from './Card';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  name: string;
  troupe?: string;
  artForms: string;
  avatar?: ImageSource | number;
  verified?: boolean;
  rating?: number;
  reviews?: number;
  following?: boolean;
  onPress?: () => void;
  onFollow?: () => void;
};

export function ArtistCard(p: Props) {
  const { t } = useTranslation();
  return (
    <Card onPress={p.onPress} accessibilityLabel={`${p.name}, ${p.artForms}`}>
      <View style={styles.row}>
        <Avatar name={p.name} source={p.avatar} size={60} />
        <View style={styles.body}>
          <View style={styles.nameRow}>
            <Text variant="title" numberOfLines={1} style={{ flexShrink: 1 }}>
              {p.troupe ?? p.name}
            </Text>
            {p.verified && <BrassShield size={18} />}
          </View>
          {p.troupe && (
            <Text variant="caption" color="body" numberOfLines={1}>
              {p.name}
            </Text>
          )}
          <Text variant="caption" color="muted" numberOfLines={1}>
            {p.artForms}
          </Text>
          {p.rating != null && (
            <View style={styles.rating}>
              <Icon name="star" size={16} color="turmeric" />
              <Text variant="label">{p.rating.toFixed(1)}</Text>
              {p.reviews != null && (
                <Text variant="caption" color="muted">
                  ({p.reviews})
                </Text>
              )}
            </View>
          )}
        </View>
      </View>
      {p.onFollow && (
        <Button
          label={t('common.follow')}
          icon={p.following ? 'check' : 'plus'}
          variant={p.following ? 'ink' : 'secondary'}
          onPress={p.onFollow}
          fullWidth
          style={{ marginTop: spacing.md }}
        />
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  body: { flex: 1, gap: 2 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rating: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
});
