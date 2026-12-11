import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { KolamPattern } from '@/components/motifs';
import { PressableScale } from '@/components/motion';
import { formatClock } from '@/lib/format';
import { haptic } from '@/lib/haptics';
import { colors, radius, spacing } from '@/lib/theme';

import { Button } from './Button';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Text } from './Text';

export type StorySection = { id: string; title: string; durationSec: number; transcript: string };

type Props = {
  title: string;
  languageLabel: string;
  sections: StorySection[];
  currentIndex: number;
  positionSec: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onSelectSection: (index: number) => void;
};

/**
 * Story mode audio guide UI (controlled). Phase 8 connects it to expo-audio
 * for background playback and lock-screen controls.
 */
export function StoryPlayer(p: Props) {
  const { t } = useTranslation();
  const [showTranscript, setShowTranscript] = useState(false);
  const section = p.sections[p.currentIndex];
  const progress = section ? Math.min(1, p.positionSec / section.durationSec) : 0;
  const isFirst = p.currentIndex === 0;
  const isLast = p.currentIndex === p.sections.length - 1;

  return (
    <View style={styles.card}>
      <KolamPattern opacity={0.1} color={colors.turmeric} size={32} />
      <View style={styles.headRow}>
        <Icon name="headphones" size={18} color="turmeric" />
        <Text
          variant="eyebrow"
          color="turmeric">{`${t('story.storyMode')} · ${p.languageLabel}`}</Text>
      </View>
      <Text variant="h1" color="paper">
        {p.title}
      </Text>
      {section && (
        <Text variant="title" color="turmeric">
          {`${p.currentIndex + 1}. ${section.title}`}
        </Text>
      )}

      <View
        style={styles.track}
        accessibilityRole="progressbar"
        accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
        <View style={[styles.fill, { width: `${progress * 100}%` }]} />
      </View>
      <View style={styles.times}>
        <Text variant="caption" color="onDark">
          {formatClock(p.positionSec)}
        </Text>
        <Text variant="caption" color="onDark">
          {formatClock(section?.durationSec ?? 0)}
        </Text>
      </View>

      <View style={styles.controls}>
        <IconButton
          icon="skip-previous"
          variant="onDark"
          accessibilityLabel={t('story.previous')}
          disabled={isFirst}
          onPress={() => p.onSelectSection(p.currentIndex - 1)}
        />
        <PressableScale
          onPress={() => {
            haptic.press();
            p.onTogglePlay();
          }}
          accessibilityRole="button"
          accessibilityLabel={p.isPlaying ? t('story.pause') : t('story.play')}
          scaleTo={0.93}
          style={styles.play}>
          <Icon name={p.isPlaying ? 'pause' : 'play'} size={38} color="ink" />
        </PressableScale>
        <IconButton
          icon="skip-next"
          variant="onDark"
          accessibilityLabel={t('story.next')}
          disabled={isLast}
          onPress={() => p.onSelectSection(p.currentIndex + 1)}
        />
      </View>

      <Text variant="eyebrow" color="onDark" style={{ marginTop: spacing.sm }}>
        {t('story.sections')}
      </Text>
      <View style={{ gap: 4 }}>
        {p.sections.map((s, i) => {
          const active = i === p.currentIndex;
          return (
            <PressableScale
              key={s.id}
              onPress={() => {
                haptic.tap();
                p.onSelectSection(i);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={[styles.sectionRow, active && styles.sectionActive]}>
              <Text variant="label" color={active ? 'turmeric' : 'onDark'} style={styles.num}>
                {i + 1}
              </Text>
              <Text
                variant="body"
                color={active ? 'paper' : 'onDark'}
                style={{ flex: 1 }}
                numberOfLines={1}>
                {s.title}
              </Text>
              <Text variant="caption" color="onDark">
                {formatClock(s.durationSec)}
              </Text>
              {active && p.isPlaying && <Icon name="volume-high" size={16} color="turmeric" />}
            </PressableScale>
          );
        })}
      </View>

      <Button
        label={showTranscript ? t('story.hideTranscript') : t('story.transcript')}
        icon="text-box-outline"
        variant="ghostOnDark"
        onPress={() => setShowTranscript((v) => !v)}
        style={{ alignSelf: 'flex-start' }}
      />
      {showTranscript && section && (
        <View style={styles.transcript}>
          <Text variant="body" color="onDark">
            {section.transcript}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.ink,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  track: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.inkSoft,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  fill: { height: 6, backgroundColor: colors.turmeric },
  times: { flexDirection: 'row', justifyContent: 'space-between' },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xl,
    marginVertical: spacing.sm,
  },
  play: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.turmeric,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  sectionActive: { backgroundColor: 'rgba(233,162,59,0.14)' },
  num: { width: 20 },
  transcript: {
    borderLeftWidth: 2,
    borderLeftColor: colors.turmeric,
    paddingLeft: spacing.md,
    paddingVertical: spacing.xs,
  },
});
