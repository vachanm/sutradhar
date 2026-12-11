import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { haptic } from '@/lib/haptics';
import { colors, radius, spacing } from '@/lib/theme';

import { Button } from './Button';
import { EmptyState } from './EmptyState';
import { Icon } from './Icon';
import { IconButton } from './IconButton';
import { Text } from './Text';

export type ScanResult = 'valid' | 'invalid' | 'used';

type Props = {
  /** Validate the scanned code (offline-capable in Phase 4). */
  onScan: (data: string) => ScanResult | Promise<ScanResult>;
  onClose?: () => void;
  /** How long the result banner shows before scanning resumes. */
  resumeAfterMs?: number;
};

const FRAME = 240;

/** Door scanner: camera with a brass frame and a big spoken-style result. */
export function QRScannerView({ onScan, onClose, resumeAfterMs = 1600 }: Props) {
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const [result, setResult] = useState<ScanResult | null>(null);
  const busy = useRef(false);

  if (!permission) return <View style={styles.fill} />;

  if (!permission.granted) {
    return (
      <View style={[styles.fill, styles.permission]}>
        <EmptyState
          title={t('scanner.allowCamera')}
          body={t('scanner.cameraNeeded')}
          action={{ label: t('scanner.allowCamera'), icon: 'camera', onPress: requestPermission }}
        />
        {onClose && <Button label={t('common.close')} variant="ghost" onPress={onClose} />}
      </View>
    );
  }

  const handle = async ({ data }: BarcodeScanningResult) => {
    if (busy.current) return;
    busy.current = true;
    let r: ScanResult;
    try {
      r = await onScan(data);
    } catch {
      r = 'invalid';
    }
    if (r === 'valid') haptic.confirm();
    else haptic.error();
    setResult(r);
    setTimeout(() => {
      setResult(null);
      busy.current = false;
    }, resumeAfterMs);
  };

  const look =
    result === 'valid'
      ? { bg: colors.success, icon: 'check-circle' as const, text: t('scanner.valid') }
      : result === 'used'
        ? { bg: colors.turmeric, icon: 'alert-circle' as const, text: t('scanner.used') }
        : { bg: colors.error, icon: 'close-circle' as const, text: t('scanner.invalid') };

  return (
    <View style={styles.fill}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={result ? undefined : handle}
      />
      <View style={styles.overlay} pointerEvents="box-none">
        <View style={styles.frame}>
          {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
            <View key={c} style={[styles.corner, cornerStyle[c]]} />
          ))}
        </View>
        <View style={styles.hint}>
          <Text variant="bodyStrong" color="paper" align="center">
            {t('scanner.pointAtQr')}
          </Text>
        </View>
      </View>
      {onClose && (
        <IconButton
          icon="close"
          variant="onDark"
          accessibilityLabel={t('common.close')}
          onPress={onClose}
          style={styles.close}
        />
      )}
      {result && (
        <Animated.View
          entering={FadeIn.duration(150)}
          exiting={FadeOut.duration(150)}
          style={[styles.result, { backgroundColor: look.bg }]}
          accessibilityLiveRegion="assertive">
          <Icon name={look.icon} size={72} color={result === 'used' ? 'ink' : 'paper'} />
          <Text variant="display" color={result === 'used' ? 'ink' : 'paper'} align="center">
            {look.text}
          </Text>
        </Animated.View>
      )}
    </View>
  );
}

const C = 34;
const W = 5;
const cornerStyle = StyleSheet.create({
  tl: { top: 0, left: 0, borderTopWidth: W, borderLeftWidth: W, borderTopLeftRadius: 14 },
  tr: { top: 0, right: 0, borderTopWidth: W, borderRightWidth: W, borderTopRightRadius: 14 },
  bl: { bottom: 0, left: 0, borderBottomWidth: W, borderLeftWidth: W, borderBottomLeftRadius: 14 },
  br: {
    bottom: 0,
    right: 0,
    borderBottomWidth: W,
    borderRightWidth: W,
    borderBottomRightRadius: 14,
  },
});

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.ink },
  permission: { justifyContent: 'center', backgroundColor: colors.paper, padding: spacing.lg },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  frame: { width: FRAME, height: FRAME },
  corner: { position: 'absolute', width: C, height: C, borderColor: colors.turmeric },
  hint: {
    marginTop: spacing.lg,
    backgroundColor: 'rgba(31,22,18,0.7)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
  },
  close: { position: 'absolute', top: spacing.xl, left: spacing.md },
  result: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
});
