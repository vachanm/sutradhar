import { useQuery } from '@tanstack/react-query';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { KolamPattern } from '@/components/motifs';
import { PressableScale } from '@/components/motion';
import { Badge, Chip, EmptyState, Icon, IconButton, Skeleton, Text } from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { apiGet, apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { formatClock } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { LANGUAGES, type LanguageCode } from '@/lib/languages';
import { colors, radius, spacing } from '@/lib/theme';
import type { ShowStory } from '@/lib/types';
import { absoluteUrl, stopPlayback } from '@/lib/voice';

const RATES = [1, 1.25, 0.85];

/**
 * Story mode (CLAUDE.md §5.1): the audio guide for a show, section by section, in any of
 * our languages. Keeps playing in the background with lock-screen controls (installed app).
 */
export default function StoryScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [lang, setLang] = useState<LanguageCode>(currentLanguage());
  const [idx, setIdx] = useState(0);
  const [rate, setRate] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const urls = useRef(new Map<string, string>());
  const wantPlay = useRef(false);
  const player = useAudioPlayer(null, { updateInterval: 500 });
  const status = useAudioPlayerStatus(player);

  const story = useQuery({
    queryKey: ['story', id, lang],
    queryFn: () => apiGet<ShowStory>(`/shows/${id}/story?lang=${lang}`),
  });
  const s = story.data;
  const sections = s?.sections ?? [];
  const section = sections[idx];

  useEffect(() => {
    stopPlayback(); // the app's other voice player
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {});
  }, []);

  const audioFor = async (i: number): Promise<string | null> => {
    const sec = sections[i];
    if (!sec) return null;
    const key = `${lang}|${sec.id}`;
    const hit = urls.current.get(key);
    if (hit) return hit;
    const { url } = await apiPost<{ url: string }>('/voice/tts', {
      text: `${sec.title}. ${sec.text}`,
      language: s?.language ?? lang,
    });
    const abs = absoluteUrl(url);
    urls.current.set(key, abs);
    return abs;
  };

  const play = async (i: number) => {
    if (!sections[i]) return;
    setIdx(i);
    setError(null);
    setLoading(true);
    wantPlay.current = true;
    try {
      const url = await audioFor(i);
      if (!url || !wantPlay.current) return;
      player.replace({ uri: url });
      player.setPlaybackRate(rate);
      player.play();
      try {
        player.setActiveForLockScreen(
          true,
          {
            title: sections[i].title,
            artist: s?.show.title ?? 'Sutradhar',
            albumTitle: 'Sutradhar',
          },
          { showSeekForward: true, showSeekBackward: true },
        );
      } catch {
        // lock-screen controls need the installed app; Expo Go may not support them
      }
      audioFor(i + 1).catch(() => {}); // warm the next section
    } catch (e) {
      setError(friendlyError(e, t));
    } finally {
      setLoading(false);
    }
  };

  // Next section when one ends (listener, so state changes happen in a callback).
  const playRef = useRef(play);
  const posRef = useRef({ idx, n: sections.length });
  useEffect(() => {
    playRef.current = play;
    posRef.current = { idx, n: sections.length };
  });
  useEffect(() => {
    const sub = player.addListener('playbackStatusUpdate', (st) => {
      if (!st.didJustFinish || !wantPlay.current) return;
      const { idx: i, n } = posRef.current;
      if (i < n - 1) playRef.current(i + 1);
      else wantPlay.current = false;
    });
    return () => sub.remove();
  }, [player]);

  const changeLanguage = (code: LanguageCode) => {
    wantPlay.current = false;
    player.pause();
    setIdx(0);
    setLang(code);
  };

  const toggle = () => {
    haptic.press();
    if (status.playing) {
      wantPlay.current = false;
      player.pause();
    } else if (status.isLoaded && status.currentTime > 0 && !status.didJustFinish) {
      wantPlay.current = true;
      player.play();
    } else play(idx);
  };

  const progress = status.duration > 0 ? Math.min(1, status.currentTime / status.duration) : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <IconButton
          icon="arrow-left"
          variant="onDark"
          size={44}
          accessibilityLabel={t('common.back')}
          onPress={() => router.back()}
        />
        <Text variant="title" color="white" style={{ flex: 1 }} numberOfLines={1}>
          {t('story.storyMode')}
        </Text>
        {s?.auto_translated && <Badge kind="neutral" icon="translate" label={t('story.auto')} />}
      </View>

      {story.isLoading ? (
        <View style={{ padding: spacing.md, gap: spacing.md }}>
          <Skeleton height={220} />
          <Skeleton height={200} />
        </View>
      ) : !s || sections.length === 0 ? (
        <View style={styles.empty}>
          <EmptyState
            icon="book-open-variant"
            title={story.isError ? friendlyError(story.error, t) : t('story.none')}
            body=" "
          />
        </View>
      ) : (
        <>
          <View style={styles.player}>
            <KolamPattern color={colors.turmeric} opacity={0.08} size={28} />
            <Text variant="eyebrow" color="turmeric">
              {s.art_form.name}
            </Text>
            <Text variant="h1" color="white" numberOfLines={2}>
              {section?.title}
            </Text>
            <Text variant="caption" color="onDark" numberOfLines={1}>
              {`${s.show.title} · ${t('story.part', { n: idx + 1, total: sections.length })}`}
            </Text>
            <View style={styles.bar}>
              <View style={[styles.fill, { width: `${progress * 100}%` }]} />
            </View>
            <View style={styles.times}>
              <Text variant="caption" color="onDark">
                {formatClock(status.currentTime || 0)}
              </Text>
              <Text variant="caption" color="onDark">
                {formatClock(status.duration || 0)}
              </Text>
            </View>
            <View style={styles.controls}>
              <IconButton
                icon="skip-previous"
                variant="onDark"
                size={52}
                accessibilityLabel={t('story.previous')}
                disabled={idx === 0}
                onPress={() => play(idx - 1)}
              />
              <PressableScale
                onPress={toggle}
                accessibilityRole="button"
                accessibilityLabel={status.playing ? t('story.pause') : t('story.play')}
                style={styles.playBtn}>
                {loading || (status.playing && status.isBuffering) ? (
                  <ActivityIndicator color={colors.ink} />
                ) : (
                  <Icon name={status.playing ? 'pause' : 'play'} size={40} color="ink" />
                )}
              </PressableScale>
              <IconButton
                icon="skip-next"
                variant="onDark"
                size={52}
                accessibilityLabel={t('story.next')}
                disabled={idx >= sections.length - 1}
                onPress={() => play(idx + 1)}
              />
            </View>
            <PressableScale
              onPress={() => {
                const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
                setRate(next);
                player.setPlaybackRate(next);
              }}
              accessibilityRole="button"
              accessibilityLabel={t('a11y.speed', { rate: `${rate}×` })}
              style={styles.rate}>
              <Text variant="label" weight="bold" color="turmeric">{`${rate}×`}</Text>
            </PressableScale>
            {error && (
              <Text variant="label" color="turmeric">
                {error}
              </Text>
            )}
          </View>

          <ScrollView contentContainerStyle={styles.body}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: spacing.sm }}>
              {LANGUAGES.filter((l) => s.languages.includes(l.code)).map((l) => (
                <Chip
                  key={l.code}
                  label={l.native}
                  selected={lang === l.code}
                  onPress={() => changeLanguage(l.code)}
                />
              ))}
            </ScrollView>
            <Text variant="h2">{t('story.transcript')}</Text>
            {sections.map((sec, i) => {
              const on = i === idx;
              return (
                <PressableScale
                  key={sec.id}
                  onPress={() => play(i)}
                  scaleTo={0.98}
                  accessibilityRole="button"
                  style={[styles.sec, on && styles.secOn]}>
                  <View style={[styles.num, on && { backgroundColor: colors.vermilion }]}>
                    {on && status.playing ? (
                      <Icon name="volume-high" size={16} color="white" />
                    ) : (
                      <Text variant="label" weight="bold" color={on ? 'white' : 'ink'}>
                        {i + 1}
                      </Text>
                    )}
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text variant="title">{sec.title}</Text>
                    <Text variant="body" color="body">
                      {sec.text}
                    </Text>
                  </View>
                </PressableScale>
              );
            })}
            {s.auto_translated && (
              <Text variant="caption" color="muted">
                {t('story.autoNote')}
              </Text>
            )}
          </ScrollView>
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.ink },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  empty: { flex: 1, backgroundColor: colors.paper, justifyContent: 'center' },
  player: { padding: spacing.lg, paddingTop: spacing.sm, gap: spacing.xs, overflow: 'hidden' },
  bar: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.15)',
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  fill: { height: '100%', backgroundColor: colors.turmeric },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    marginTop: spacing.sm,
  },
  playBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.turmeric,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rate: {
    alignSelf: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: 'rgba(233,162,59,0.5)',
  },
  body: {
    padding: spacing.md,
    gap: spacing.md,
    paddingBottom: spacing.xxl,
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    flexGrow: 1,
  },
  sec: {
    flexDirection: 'row',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
  },
  secOn: { borderWidth: 2, borderColor: colors.vermilion },
  num: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
