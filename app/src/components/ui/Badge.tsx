import { useTranslation } from 'react-i18next';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { BrassShield } from '@/components/motifs';
import { colors, radius, spacing, type ColorToken } from '@/lib/theme';

import { Icon, type IconName } from './Icon';
import { Text } from './Text';

export type BadgeKind = 'verified' | 'testMode' | 'deal' | 'success' | 'warning' | 'neutral';

const LOOK: Record<BadgeKind, { bg: string; fg: ColorToken; border?: string; icon?: IconName }> = {
  verified: { bg: colors.card, fg: 'brassDark', border: colors.brass },
  testMode: { bg: colors.ink, fg: 'turmeric', icon: 'flask-outline' },
  deal: { bg: colors.vermilion, fg: 'paper', icon: 'tag-outline' },
  success: { bg: colors.successTint, fg: 'success', icon: 'check-circle-outline' },
  warning: { bg: colors.turmericTint, fg: 'ink', icon: 'alert-outline' },
  neutral: { bg: colors.sand, fg: 'body' },
};

type Props = {
  kind: BadgeKind;
  label?: string;
  icon?: IconName;
  style?: StyleProp<ViewStyle>;
};

/** Status is never colour alone: every badge has a word and usually an icon. */
export function Badge({ kind, label, icon, style }: Props) {
  const { t } = useTranslation();
  const look = LOOK[kind];
  const text =
    label ??
    (kind === 'verified'
      ? t('badge.verified')
      : kind === 'testMode'
        ? 'TEST MODE' // always English so judges recognise it
        : kind === 'deal'
          ? t('badge.deal')
          : '');
  const iconName = icon ?? look.icon;
  return (
    <View
      style={[
        styles.base,
        { backgroundColor: look.bg, borderColor: look.border ?? look.bg },
        style,
      ]}
      accessibilityRole="text"
      accessibilityLabel={text}>
      {kind === 'verified' ? (
        <BrassShield size={16} />
      ) : (
        iconName && <Icon name={iconName} size={15} color={look.fg} />
      )}
      <Text variant="eyebrow" color={look.fg} numberOfLines={1} style={{ letterSpacing: 0.6 }}>
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 5,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
});
