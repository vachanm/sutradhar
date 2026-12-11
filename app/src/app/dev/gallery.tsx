import { router } from 'expo-router';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ArtFormIcon,
  BrassShield,
  FireRing,
  KolamPattern,
  Lamp,
  TempleBorder,
} from '@/components/motifs';
import { Celebration, FadeInRise } from '@/components/motion';
import {
  ArtistCard,
  Badge,
  BottomSheet,
  Button,
  Card,
  Chip,
  ConfirmActionCard,
  EmptyState,
  EventCard,
  GuideCard,
  IconButton,
  LanguagePicker,
  MapMarker,
  MicButton,
  OpenSplitBar,
  PriceBreakdown,
  QRScannerView,
  ReadAloudButton,
  SeatsRing,
  SectionHeader,
  Skeleton,
  SkeletonEventCard,
  StoryPlayer,
  Text,
  TicketCard,
  useToast,
  type MicState,
  type ReadAloudState,
  type ScanResult,
  type StorySection,
  type TextVariant,
} from '@/components/ui';
import i18n, { currentLanguage, setLanguage } from '@/i18n';
import { LANGUAGES } from '@/lib/languages';
import { colors, radius, spacing, type ColorToken } from '@/lib/theme';
import { UIModeProvider, type UIMode } from '@/lib/ui-mode';

const photo = {
  fire: require('@/assets/images/photos/kalari-fire-rings.jpg'),
  sparks: require('@/assets/images/photos/kalari-sparks.jpg'),
  urumi: require('@/assets/images/photos/kalari-urumi.jpg'),
  weapons: require('@/assets/images/photos/kalari-weapons.jpg'),
};

// Sample content for the gallery only (real story text lives in supabase/seed.sql).
const STORY: StorySection[] = [
  {
    id: 'what',
    title: 'What is Kalaripayattu',
    durationSec: 48,
    transcript:
      'Kalaripayattu is a martial art from Kerala. Students train in a kalari, a training ground, under a teacher called a gurukkal.',
  },
  {
    id: 'body',
    title: 'Body training',
    durationSec: 62,
    transcript:
      'The show begins with body exercises: kicks, leaps and animal-inspired stances that build balance and flexibility.',
  },
  {
    id: 'weapons',
    title: 'Sticks, swords and shields',
    durationSec: 75,
    transcript:
      'Fighters move on to weapons: wooden sticks, then sword and shield, and the urumi, a long flexible blade.',
  },
  {
    id: 'fire',
    title: 'The fire rings',
    durationSec: 40,
    transcript:
      'In many evening shows, performers leap through rings of fire to close the programme.',
  },
];

const SWATCHES: ColorToken[] = [
  'ink',
  'paper',
  'sand',
  'card',
  'vermilion',
  'turmeric',
  'brass',
  'body',
  'muted',
  'onDark',
  'hairline',
  'success',
  'error',
];

const TYPE: TextVariant[] = ['display', 'h1', 'h2', 'title', 'body', 'label', 'caption', 'eyebrow'];

const ART_FORMS = [
  'kalaripayattu',
  'kathakali',
  'mohiniyattam',
  'yakshagana',
  'dollu-kunitha',
  'craft',
  'music',
  'walk',
  'theatre',
];

/** Hidden Design Gallery (long-press the title on Home). Every component, live. */
export default function Gallery() {
  const { t } = useTranslation();
  const toast = useToast();
  const [mode, setMode] = useState<UIMode>('customer');
  const [lang, setLang] = useState(currentLanguage());
  const [chips, setChips] = useState<string[]>(['tonight']);
  const [mic, setMic] = useState<MicState>('idle');
  const [readAloud, setReadAloud] = useState<ReadAloudState>('idle');
  const [approval, setApproval] = useState<'waiting' | 'approved' | 'rejected'>('waiting');
  const [celebrate, setCelebrate] = useState(0);
  const [sheet, setSheet] = useState(false);
  const [scanner, setScanner] = useState(false);
  const [loading, setLoading] = useState(true);
  const [story, setStory] = useState({ index: 0, pos: 0, playing: false });
  const scanned = useRef(new Set<string>());

  // Fake playback for the story player demo.
  useEffect(() => {
    if (!story.playing) return;
    const id = setInterval(() => {
      setStory((s) => {
        const dur = STORY[s.index].durationSec;
        if (s.pos + 1 < dur) return { ...s, pos: s.pos + 1 };
        if (s.index + 1 < STORY.length) return { ...s, index: s.index + 1, pos: 0 };
        return { ...s, playing: false };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [story.playing]);

  const toggleChip = (id: string) =>
    setChips((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));

  const nextMic = () =>
    setMic(
      (m) =>
        (
          ({
            idle: 'listening',
            listening: 'thinking',
            thinking: 'speaking',
            speaking: 'idle',
          }) as const
        )[m],
    );

  const onScan = (data: string): ScanResult => {
    if (!data.startsWith('SDR-')) return 'invalid';
    if (scanned.current.has(data)) return 'used';
    scanned.current.add(data);
    return 'valid';
  };

  return (
    <UIModeProvider mode={mode}>
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.header}>
          <IconButton
            icon="arrow-left"
            accessibilityLabel="Back"
            variant="plain"
            onPress={() => router.back()}
          />
          <Text variant="h2" style={{ flex: 1 }}>
            Design Gallery
          </Text>
          <ReadAloudButton
            state={readAloud}
            onPress={() =>
              setReadAloud((s) => {
                if (s !== 'idle') return 'idle';
                setTimeout(() => setReadAloud((x) => (x === 'loading' ? 'playing' : x)), 900);
                return 'loading';
              })
            }
          />
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          {/* Controls */}
          <Card tone="sand" raised={false}>
            <Text variant="label" color="body">
              Size mode
            </Text>
            <View style={[styles.wrapRow, { marginTop: spacing.sm }]}>
              <Chip
                label="Customer"
                icon="account"
                selected={mode === 'customer'}
                onPress={() => setMode('customer')}
              />
              <Chip
                label="Artist (big buttons)"
                icon="drama-masks"
                selected={mode === 'artist'}
                onPress={() => setMode('artist')}
              />
            </View>
          </Card>

          <Section eyebrow="Tokens" title="Colours">
            <View style={styles.swatches}>
              {SWATCHES.map((c) => (
                <View key={c} style={styles.swatch}>
                  <View style={[styles.chipColor, { backgroundColor: colors[c] }]} />
                  <Text variant="caption">{c}</Text>
                  <Text variant="caption" color="muted">
                    {colors[c]}
                  </Text>
                </View>
              ))}
            </View>
          </Section>

          <Section eyebrow="Type" title="Typography">
            {TYPE.map((v) => (
              <Text key={v} variant={v}>
                {`${v} — Tonight in Munnar`}
              </Text>
            ))}
            <Text variant="number">₹1,25,000</Text>
            <Text variant="eyebrow" color="vermilion" style={{ marginTop: spacing.md }}>
              Every script, same component
            </Text>
            {LANGUAGES.map((l) => (
              <View key={l.code} style={styles.scriptRow}>
                <Text variant="caption" color="muted" style={{ width: 76 }}>
                  {l.english}
                </Text>
                <Text variant="title" style={{ flex: 1 }}>
                  {i18n.getFixedT(l.code)('agent.talk')}
                </Text>
              </View>
            ))}
            <Text variant="caption" color="muted" style={{ marginTop: spacing.sm }}>
              Code-mixed speech, as artists say it:
            </Text>
            <Text variant="body">Saturday ആറു മണിക്ക് show വേണം, 50 seats</Text>
            <Text variant="body">ಶನಿವಾರ 6 ಗಂಟೆಗೆ show, 50 seats ₹400</Text>
          </Section>

          <Section eyebrow="Language" title="Language picker">
            <LanguagePicker
              value={lang}
              onChange={(c) => {
                setLang(c);
                setLanguage(c);
              }}
            />
            <Text variant="caption" color="muted">
              Changes every translated label on this screen.
            </Text>
          </Section>

          <Section eyebrow="Motifs" title="Folk motifs (original SVG)">
            <View style={styles.kolamBox}>
              <KolamPattern opacity={0.5} />
              <Text variant="label" color="body">
                Kolam dot grid
              </Text>
            </View>
            <TempleBorder />
            <TempleBorder color={colors.vermilion} height={18} />
            <View style={styles.wrapRow}>
              <BrassShield size={56} />
              <BrassShield size={40} check={false} />
              <Lamp size={88} />
              <Lamp size={88} lit={false} />
              <View style={styles.ringDemo}>
                <FireRing size={56} active />
                <View style={styles.ringCore} />
              </View>
            </View>
            <View style={styles.wrapRow}>
              {ART_FORMS.map((a) => (
                <View key={a} style={styles.glyph}>
                  <ArtFormIcon slug={a} size={30} />
                  <Text variant="caption" color="muted" style={{ fontSize: 11, lineHeight: 14 }}>
                    {a}
                  </Text>
                </View>
              ))}
            </View>
          </Section>

          <Section eyebrow="Actions" title="Buttons">
            <Button
              label="Book 2 seats"
              icon="ticket-outline"
              fullWidth
              onPress={() => setCelebrate((n) => n + 1)}
            />
            <Button label="Directions" icon="directions" variant="secondary" />
            <Button label="Add a guide" icon="plus" variant="ghost" />
            <Button label="Publish show" icon="check-bold" variant="ink" size="lg" fullWidth />
            <View style={styles.wrapRow}>
              <Button label="Loading" loading />
              <Button label="Disabled" disabled />
            </View>
            <View style={styles.wrapRow}>
              <IconButton icon="heart-outline" accessibilityLabel="Save" />
              <IconButton icon="share-variant" accessibilityLabel="Share" variant="plain" />
              <IconButton icon="map" accessibilityLabel="Map" variant="ink" />
              <IconButton icon="microphone" accessibilityLabel="Talk" variant="primary" />
              <ReadAloudButton />
            </View>
          </Section>

          <Section eyebrow="Labels" title="Badges & chips">
            <View style={styles.wrapRow}>
              <Badge kind="verified" />
              <Badge kind="testMode" />
              <Badge kind="deal" />
              <Badge kind="success" label="Paid" />
              <Badge kind="warning" label="Unpaid" />
              <Badge kind="neutral" label="Draft" />
            </View>
            <View style={styles.wrapRow}>
              {[
                { id: 'tonight', label: t('show.tonight'), icon: 'weather-night' as const },
                { id: 'weekend', label: 'Weekend', icon: 'calendar-weekend' as const },
                { id: 'family', label: 'Family', icon: 'human-male-child' as const },
              ].map((c) => (
                <Chip
                  key={c.id}
                  label={c.label}
                  icon={c.icon}
                  selected={chips.includes(c.id)}
                  onPress={() => toggleChip(c.id)}
                />
              ))}
              <Chip
                label="Martial arts"
                artForm="kalaripayattu"
                selected={chips.includes('kalari')}
                onPress={() => toggleChip('kalari')}
              />
              <Chip
                label="Dance"
                artForm="mohiniyattam"
                selected={chips.includes('dance')}
                onPress={() => toggleChip('dance')}
              />
            </View>
          </Section>

          <Section
            eyebrow="Discovery"
            title="Event cards"
            action={{ label: t('common.seeAll'), onPress: () => {} }}>
            <FadeInRise index={0}>
              <EventCard
                title="Kalaripayattu: Fire and Steel"
                troupe="Anachal Kalari Sangham"
                artForm="kalaripayattu"
                artFormLabel="Kalaripayattu"
                image={photo.fire}
                when={`${t('show.tonight')} · 6:00 pm`}
                venue="Anachal, Munnar"
                distanceKm={2.4}
                price={400}
                dealPrice={300}
                seatsLeft={20}
                seatsTotal={50}
                verified
              />
            </FadeInRise>
            <FadeInRise index={1}>
              <EventCard
                variant="compact"
                title="Urumi and shield masters"
                troupe="Periyar Kalari Troupe"
                artForm="kalaripayattu"
                artFormLabel="Kalaripayattu"
                image={photo.urumi}
                when="Sat · 7:30 pm"
                venue="Kochi"
                price={350}
                seatsLeft={4}
                seatsTotal={40}
              />
            </FadeInRise>
            <FadeInRise index={2}>
              <SkeletonEventCard />
            </FadeInRise>
          </Section>

          <Section eyebrow="People" title="Artist & guide cards">
            <ArtistCard
              name="Rajan Gurukkal"
              troupe="Anachal Kalari Sangham"
              artForms="Kalaripayattu · 12 performers"
              avatar={photo.weapons}
              verified
              rating={4.8}
              reviews={126}
              onFollow={() => {}}
            />
            <GuideCard
              name="Meera Thomas"
              area="Munnar town & tea estates"
              languages={['English', 'हिन्दी', 'മലയാളം', 'தமிழ்']}
              ratePerHour={500}
              rating={4.9}
              onBook={() => {}}
            />
          </Section>

          <Section eyebrow="Wallet" title="Paper ticket">
            <TicketCard
              title="Kalaripayattu: Fire and Steel"
              troupe="Anachal Kalari Sangham"
              when="Sat 27 Sep · 6:00 – 7:00 pm"
              venue="Kalari hall, Anachal, Munnar"
              qty={2}
              serial="SDR-0427"
              qrValue="SDR-TEST-0427"
              stampDate="27 SEP"
              amount={800}
              testMode
            />
          </Section>

          <Section eyebrow="Money" title="Seats, price & open split">
            <View style={styles.ringRow}>
              <SeatsRing sold={30} total={50} />
              <View style={{ flex: 1, gap: 4 }}>
                <Text variant="h2">Tonight&apos;s show</Text>
                <Text variant="body" color="body">
                  {t('show.seatsLeft', { count: 20 })}
                </Text>
                <Text variant="caption" color="muted">
                  Ring animates on mount
                </Text>
              </View>
            </View>
            <Card>
              <PriceBreakdown
                testMode
                rows={[
                  { label: '2 × Kalaripayattu ticket', amount: 800 },
                  { label: 'Local guide (1 hour)', amount: 500, hint: 'Meera · English' },
                  { label: 'Referral discount', amount: -50 },
                ]}
              />
            </Card>
            <Card>
              <OpenSplitBar
                segments={[
                  { label: t('price.artists'), amount: 320 },
                  { label: t('price.villageFund'), amount: 40 },
                  { label: t('price.platform'), amount: 40 },
                ]}
              />
            </Card>
          </Section>

          <Section eyebrow="Agent" title="Voice & approvals">
            <View style={styles.center}>
              <MicButton state={mic} onPress={nextMic} />
              <Text variant="caption" color="muted" style={{ marginTop: spacing.sm }}>
                Tap to step through the states
              </Text>
            </View>
            <ConfirmActionCard
              title="Publish Saturday's show?"
              summary="Kalaripayattu at Anachal Kalari Hall, Saturday 6 pm, 50 seats."
              rows={[
                { label: 'When', value: 'Sat 4 Jan, 6:00 pm', icon: 'calendar-clock' },
                { label: 'Seats', value: '50', icon: 'seat-outline' },
                { label: 'Ticket', value: '₹400', icon: 'ticket-outline' },
              ]}
              status={approval}
              onReadAloud={() => {}}
              onYes={() => {
                setApproval('approved');
                setCelebrate((n) => n + 1);
                toast.show({
                  message: t('undo.published'),
                  icon: 'check-circle',
                  onUndo: () => {
                    setApproval('waiting');
                    toast.show({ message: t('undo.undone'), icon: 'undo-variant' });
                  },
                });
              }}
              onNo={() => setApproval('rejected')}
            />
            <ConfirmActionCard
              title="Sign the booking agreement?"
              summary="St. Mary's School, Republic Day, 26 Jan. Advance 30% now, balance after the show."
              amount={25000}
              requiresOtp
              onYes={() => {}}
              onNo={() => {}}
            />
            {approval !== 'waiting' && (
              <Button
                label="Reset approval demo"
                variant="ghost"
                icon="restore"
                onPress={() => setApproval('waiting')}
              />
            )}
          </Section>

          <Section eyebrow="Story mode" title="Audio guide player">
            <StoryPlayer
              title="Kalaripayattu"
              languageLabel="English"
              sections={STORY}
              currentIndex={story.index}
              positionSec={story.pos}
              isPlaying={story.playing}
              onTogglePlay={() => setStory((s) => ({ ...s, playing: !s.playing }))}
              onSelectSection={(i) => setStory((s) => ({ ...s, index: i, pos: 0 }))}
            />
          </Section>

          <Section eyebrow="Map" title="Markers & bottom sheet">
            <View style={styles.mapDemo}>
              <KolamPattern opacity={0.2} size={22} />
              <MapMarker artForm="kalaripayattu" />
              <MapMarker artForm="kathakali" selected label="₹400" />
              <MapMarker artForm="yakshagana" deal />
              <MapMarker artForm="walk" />
            </View>
            <Button
              label="Open bottom sheet"
              icon="arrow-up"
              variant="secondary"
              fullWidth
              onPress={() => setSheet(true)}
            />
          </Section>

          <Section eyebrow="Feedback" title="Toasts, empty, loading">
            <Button
              label="Cancel with undo"
              icon="close-circle-outline"
              variant="secondary"
              fullWidth
              onPress={() =>
                toast.show({
                  message: t('undo.cancelled'),
                  icon: 'information-outline',
                  onUndo: () => {},
                })
              }
            />
            <Button
              label="Offline message"
              icon="wifi-off"
              variant="secondary"
              fullWidth
              onPress={() =>
                toast.show({ message: t('offline.willSend'), icon: 'cloud-upload-outline' })
              }
            />
            <Button
              label="Celebrate"
              icon="party-popper"
              variant="secondary"
              fullWidth
              onPress={() => setCelebrate((n) => n + 1)}
            />
            <Card>
              <EmptyState
                action={{ label: t('common.retry'), icon: 'refresh', onPress: () => {} }}
              />
            </Card>
            <Card>
              <View style={{ gap: spacing.sm }}>
                {loading ? (
                  <>
                    <Skeleton width="70%" height={22} />
                    <Skeleton />
                    <Skeleton width="45%" />
                  </>
                ) : (
                  <Text variant="body">Content loaded.</Text>
                )}
                <Button
                  label={loading ? 'Finish loading' : 'Show skeleton'}
                  variant="ghost"
                  onPress={() => setLoading((v) => !v)}
                />
              </View>
            </Card>
          </Section>

          <Section eyebrow="Door" title="QR ticket scanner">
            <Text variant="body" color="body">
              Opens the camera. Scan the ticket above from another phone: first scan is valid, the
              second says already checked in.
            </Text>
            <Button
              label="Open scanner"
              icon="qrcode-scan"
              fullWidth
              onPress={() => setScanner(true)}
            />
          </Section>

          <View style={{ height: spacing.xxl * 2 }} />
        </ScrollView>

        <BottomSheet visible={sheet} onClose={() => setSheet(false)}>
          <Text variant="h2">Kalaripayattu: Fire and Steel</Text>
          <EventCard
            variant="compact"
            title="Tonight · 6:00 pm"
            troupe="Anachal Kalari Sangham"
            artForm="kalaripayattu"
            artFormLabel="Kalaripayattu"
            image={photo.sparks}
            when="Anachal, Munnar · 2.4 km"
            venue="Anachal"
            price={400}
            seatsLeft={20}
            seatsTotal={50}
          />
          <Button
            label={t('common.book')}
            icon="ticket-outline"
            fullWidth
            onPress={() => setSheet(false)}
          />
        </BottomSheet>

        <Celebration trigger={celebrate} />

        <Modal visible={scanner} animationType="slide" onRequestClose={() => setScanner(false)}>
          <UIModeProvider mode="artist">
            <QRScannerView onScan={onScan} onClose={() => setScanner(false)} />
          </UIModeProvider>
        </Modal>
      </SafeAreaView>
    </UIModeProvider>
  );
}

function Section({
  eyebrow,
  title,
  action,
  children,
}: {
  eyebrow: string;
  title: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
}) {
  return (
    <View style={styles.section}>
      <SectionHeader eyebrow={eyebrow} title={title} action={action} />
      <View style={{ gap: spacing.md }}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
  },
  scroll: { padding: spacing.md, gap: spacing.xl },
  section: { gap: spacing.md },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: spacing.sm },
  swatches: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  swatch: { width: '30%', gap: 2 },
  chipColor: {
    height: 44,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  scriptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  kolamBox: {
    height: 96,
    borderRadius: radius.md,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ringDemo: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  ringCore: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.vermilion },
  glyph: { width: 72, alignItems: 'center', gap: 2, paddingVertical: 4 },
  ringRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  center: { alignItems: 'center', paddingVertical: spacing.lg },
  mapDemo: {
    height: 140,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    overflow: 'hidden',
  },
});
