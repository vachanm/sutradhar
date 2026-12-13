import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { IconButton, Text } from '@/components/ui';
import { useInbox } from '@/lib/notifications';
import { colors } from '@/lib/theme';

/** Bell with the unread count; opens the inbox. */
export function NotificationBell({ size = 44 }: { size?: number }) {
  const { t } = useTranslation();
  const inbox = useInbox();
  const unread = inbox.data?.unread ?? 0;
  return (
    <View>
      <IconButton
        icon={unread ? 'bell-ring-outline' : 'bell-outline'}
        variant="soft"
        size={size}
        accessibilityLabel={unread ? t('notify.unread', { count: unread }) : t('notify.title')}
        onPress={() => router.push('/notifications')}
      />
      {unread > 0 && (
        <View style={styles.badge} pointerEvents="none">
          <Text variant="eyebrow" color="white" style={{ fontSize: 11, lineHeight: 13 }}>
            {unread > 9 ? '9+' : unread}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: 'absolute',
    top: -3,
    right: -3,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    backgroundColor: colors.vermilion,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
