import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  Avatar,
  Badge,
  BottomSheet,
  Button,
  Card,
  EventCard,
  Icon,
  LanguagePicker,
  SectionHeader,
  Text,
  type IconName,
} from '@/components/ui';
import { LocationSheet } from '@/features/customer/LocationSheet';
import { currentLanguage, setLanguage } from '@/i18n';
import { useAuth } from '@/lib/auth';
import { useMode } from '@/lib/mode';
import { formatShowTime } from '@/lib/datetime';
import { formatINR } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { languageInfo } from '@/lib/languages';
import { useSearchPoint } from '@/lib/location';
import { mediaSource } from '@/lib/media';
import { useBookings, useSavedShows } from '@/lib/queries';
import { colors, spacing } from '@/lib/theme';

export default function Profile() {
  const { t } = useTranslation();
  const { profile, signOut } = useAuth();
  const at = useSearchPoint();
  const saved = useSavedShows();
  const bookings = useBookings();
  const [lang, setLang] = useState(currentLanguage());
  const [langOpen, setLangOpen] = useState(false);
  const [locOpen, setLocOpen] = useState(false);
  const setMode = useMode((s) => s.setMode);

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.me}>
          <Avatar name={profile?.name ?? profile?.phone ?? '?'} size={64} />
          <View style={{ flex: 1 }}>
            <Text variant="h2">{profile?.name ?? t('profile.title')}</Text>
            <Text variant="caption" color="body">
              {profile?.phone}
            </Text>
          </View>
        </View>

        <Card padded={false}>
          <Row
            icon="party-popper"
            label={t('request.new')}
            value=""
            onPress={() => router.push('/request/new')}
          />
          <Row
            icon="email-outline"
            label={t('request.myTitle')}
            value=""
            onPress={() => router.push('/my-requests')}
          />
        </Card>

        <Card padded={false}>
          <Row
            icon="translate"
            label={t('profile.language')}
            value={languageInfo(lang).native}
            onPress={() => setLangOpen(true)}
          />
          <Row
            icon="map-marker-outline"
            label={t('profile.location')}
            value={at.label ?? t('explore.nearMe')}
            onPress={() => setLocOpen(true)}
          />
          {profile?.guide_id ? (
            <Row
              icon="walk"
              label={t('guides.dashboard')}
              value=""
              onPress={() => {
                setMode('guide');
                router.replace('/guide-home');
              }}
            />
          ) : null}
          <Row
            icon="drama-masks"
            label={t('profile.artistMode')}
            value=""
            onPress={() => {
              setMode('artist');
              router.replace(profile?.artist_id ? '/home' : '/artist-setup');
            }}
          />
        </Card>

        <SectionHeader title={t('profile.saved')} border={false} />
        {(saved.data ?? []).length === 0 ? (
          <Text variant="body" color="body">
            {t('profile.noSaved')}
          </Text>
        ) : (
          (saved.data ?? []).map((s) => (
            <EventCard
              key={s.id}
              variant="compact"
              title={s.title}
              troupe={s.artist.troupe_name}
              artForm={s.art_form}
              artFormIcon={s.art_form_icon}
              artFormLabel={s.art_form_name}
              image={mediaSource(s.media[0])}
              when={formatShowTime(s.starts_at, t)}
              venue={s.venue.name}
              price={s.price}
              dealPrice={s.deal_price ?? undefined}
              seatsLeft={s.seats_left}
              seatsTotal={s.seats_total}
              onPress={() => router.push(`/show/${s.id}`)}
            />
          ))
        )}

        <SectionHeader title={t('profile.payments')} border={false} />
        <Card padded={false}>
          {(bookings.data ?? []).slice(0, 12).map((b) => (
            <Pressable
              key={b.id}
              onPress={() => b.ticket && router.push(`/ticket/${b.id}`)}
              style={styles.payRow}
              accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {b.show.title}
                </Text>
                <Text variant="caption" color="muted">
                  {`${formatShowTime(b.created_at, t)} · ${b.payment.provider === 'razorpay' ? 'Razorpay' : 'In-app'}`}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 2 }}>
                <Text variant="bodyStrong">{formatINR(b.amount)}</Text>
                <Badge
                  kind={
                    b.status === 'confirmed'
                      ? 'success'
                      : b.status === 'refunded'
                        ? 'warning'
                        : 'neutral'
                  }
                  label={
                    b.status === 'confirmed'
                      ? t('ticket.paid')
                      : b.status === 'refunded'
                        ? t('tickets.refunded')
                        : b.status
                  }
                />
              </View>
            </Pressable>
          ))}
          {(bookings.data ?? []).length === 0 && (
            <Text variant="body" color="body" style={{ padding: spacing.md }}>
              —
            </Text>
          )}
        </Card>
        <Badge kind="testMode" style={{ alignSelf: 'center' }} />

        <Button
          label={t('auth.signOut')}
          icon="logout"
          variant="secondary"
          fullWidth
          onPress={signOut}
        />
        <Button
          label={t('profile.devTools')}
          icon="tools"
          variant="ghost"
          onPress={() => router.push('/dev/status')}
          style={{ alignSelf: 'center' }}
        />
      </ScrollView>

      <BottomSheet visible={langOpen} onClose={() => setLangOpen(false)}>
        <Text variant="h2">{t('language.choose')}</Text>
        <ScrollView style={{ maxHeight: 460 }}>
          <LanguagePicker
            value={lang}
            onChange={(c) => {
              haptic.confirm();
              setLang(c);
              setLanguage(c);
              setLangOpen(false);
            }}
          />
        </ScrollView>
      </BottomSheet>
      <LocationSheet visible={locOpen} onClose={() => setLocOpen(false)} />
    </SafeAreaView>
  );
}

function Row({
  icon,
  label,
  value,
  onPress,
}: {
  icon: IconName;
  label: string;
  value: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={styles.row}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}>
      <Icon name={icon} size={22} color="vermilion" />
      <Text variant="body" style={{ flex: 1 }}>
        {label}
      </Text>
      <Text variant="bodyStrong" color="body">
        {value}
      </Text>
      <Icon name="chevron-right" size={22} color="muted" />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  scroll: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl },
  me: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
});
