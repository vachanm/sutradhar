import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import Svg, { Line } from 'react-native-svg';

import { KolamPattern, TempleBorder } from '@/components/motifs';
import { formatINR } from '@/lib/format';
import { colors, radius, shadow, spacing } from '@/lib/theme';

import { Badge } from './Badge';
import { Icon } from './Icon';
import { Text } from './Text';

type Props = {
  title: string;
  troupe: string;
  when: string;
  venue: string;
  qty: number;
  serial: string;
  qrValue: string;
  /** Short date for the rubber stamp, e.g. "27 SEP". */
  stampDate: string;
  amount?: number;
  testMode?: boolean;
  /** Colour behind the card, so the perforation notches look cut out. */
  backdrop?: string;
};

/** Paper ticket: temple border, rubber stamp, perforation, QR stub. */
export function TicketCard(p: Props) {
  const { t } = useTranslation();
  const backdrop = p.backdrop ?? colors.paper;
  return (
    <View
      style={[styles.ticket, shadow.card]}
      accessibilityLabel={`${p.title}. ${t('ticket.admit', { count: p.qty })}. ${p.when}. ${p.venue}. ${t('ticket.serial')} ${p.serial}`}>
      <TempleBorder color={colors.vermilion} height={12} flip />
      <View style={styles.top}>
        <KolamPattern opacity={0.08} size={30} />
        <Text variant="eyebrow" color="vermilion">
          {`Sutradhar · ${t('ticket.admit', { count: p.qty })}`}
        </Text>
        <Text variant="h1" style={styles.title} numberOfLines={2}>
          {p.title}
        </Text>
        <Text variant="caption" color="body" numberOfLines={1}>
          {p.troupe}
        </Text>
        <View style={styles.rows}>
          <Row icon="calendar-clock" text={p.when} />
          <Row icon="map-marker-outline" text={p.venue} />
        </View>
        <Stamp date={p.stampDate} label={t('ticket.paid')} />
      </View>

      <View style={styles.perf}>
        <View style={[styles.notch, styles.notchL, { backgroundColor: backdrop }]} />
        <Svg height={2} style={styles.dash}>
          <Line
            x1="0"
            y1="1"
            x2="100%"
            y2="1"
            stroke={colors.hairline}
            strokeWidth={2}
            strokeDasharray="6 6"
          />
        </Svg>
        <View style={[styles.notch, styles.notchR, { backgroundColor: backdrop }]} />
      </View>

      <View style={styles.stub}>
        <View style={styles.qr}>
          <QRCode value={p.qrValue} size={120} color={colors.ink} backgroundColor={colors.card} />
        </View>
        <View style={styles.stubText}>
          <Text variant="caption" color="muted">
            {t('ticket.serial')}
          </Text>
          <Text variant="h2" selectable>
            {p.serial}
          </Text>
          {p.amount != null && <Text variant="bodyStrong">{formatINR(p.amount)}</Text>}
          <Text variant="caption" color="body">
            {t('ticket.showAtDoor')}
          </Text>
          {p.testMode && <Badge kind="testMode" style={{ marginTop: 4 }} />}
        </View>
      </View>
    </View>
  );
}

function Row({ icon, text }: { icon: 'calendar-clock' | 'map-marker-outline'; text: string }) {
  return (
    <View style={styles.row}>
      <Icon name={icon} size={18} color="vermilion" />
      <Text variant="label" numberOfLines={2} style={{ flex: 1 }}>
        {text}
      </Text>
    </View>
  );
}

function Stamp({ date, label }: { date: string; label: string }) {
  return (
    <View style={styles.stamp} pointerEvents="none" accessibilityElementsHidden>
      <View style={styles.stampInner}>
        <Text variant="eyebrow" color="vermilion" style={styles.stampSmall}>
          {label}
        </Text>
        <Text variant="h2" color="vermilion" style={styles.stampDate}>
          {date}
        </Text>
        <Text variant="eyebrow" color="vermilion" style={styles.stampSmall}>
          SUTRADHAR
        </Text>
      </View>
    </View>
  );
}

const NOTCH = 22;
const styles = StyleSheet.create({
  ticket: {
    backgroundColor: colors.card,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  top: { padding: spacing.md, paddingTop: spacing.sm, gap: 2, overflow: 'hidden' },
  title: { marginTop: 4, paddingRight: 84 },
  rows: { gap: 6, marginTop: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  perf: { height: NOTCH, justifyContent: 'center' },
  dash: { marginHorizontal: NOTCH / 2 + 6, width: undefined, alignSelf: 'stretch' },
  notch: {
    position: 'absolute',
    width: NOTCH,
    height: NOTCH,
    borderRadius: NOTCH / 2,
    borderWidth: 1,
    borderColor: colors.hairline,
  },
  notchL: { left: -NOTCH / 2 - 1 },
  notchR: { right: -NOTCH / 2 - 1 },
  stub: { flexDirection: 'row', padding: spacing.md, paddingTop: spacing.xs, gap: spacing.md },
  qr: {
    padding: 6,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.xs,
  },
  stubText: { flex: 1, gap: 2, justifyContent: 'center' },
  stamp: {
    position: 'absolute',
    right: spacing.md,
    top: spacing.md,
    width: 84,
    height: 84,
    borderRadius: 42,
    borderWidth: 2.5,
    borderColor: colors.vermilion,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-14deg' }],
    opacity: 0.82,
  },
  stampInner: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 1,
    borderColor: colors.vermilion,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stampSmall: { fontSize: 8, lineHeight: 10, letterSpacing: 1 },
  stampDate: { fontSize: 17, lineHeight: 20 },
});
