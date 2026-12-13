import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { Badge, BottomSheet, Button, Icon, OtpInput, Text } from '@/components/ui';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { spacing } from '@/lib/theme';

/**
 * Sign with a one-time code (CLAUDE.md §6.4: contracts need Yes + OTP).
 * `send` asks the server for a code (TEST MODE: demo code), `submit` signs with it.
 */
export function OtpSheet({
  visible,
  onClose,
  send,
  submit,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  send: () => Promise<unknown>;
  submit: (code: string) => Promise<unknown>;
  title: string;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ask = async () => {
    setBusy(true);
    setError(null);
    try {
      await send();
      setSent(true);
    } catch (e) {
      setError(friendlyError(e, t));
    } finally {
      setBusy(false);
    }
  };

  const go = async (value = code) => {
    if (value.length !== 6) return;
    setBusy(true);
    setError(null);
    try {
      await submit(value);
      haptic.confirm();
      setCode('');
      setSent(false);
      onClose();
    } catch (e) {
      haptic.error();
      setError(friendlyError(e, t));
      setCode('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onClose={() => {
        setSent(false);
        setCode('');
        setError(null);
        onClose();
      }}>
      <View style={styles.head}>
        <Icon name="shield-lock-outline" size={26} color="vermilion" />
        <Text variant="h2" style={{ flex: 1 }}>
          {title}
        </Text>
      </View>
      {!sent ? (
        <>
          <Text variant="body" color="body">
            {t('contract.otpWhy')}
          </Text>
          <Button
            label={t('contract.sendCode')}
            icon="message-lock-outline"
            size="lg"
            fullWidth
            loading={busy}
            onPress={ask}
          />
        </>
      ) : (
        <>
          <View style={styles.test}>
            <Badge kind="testMode" />
            <Text variant="label" color="body">
              {t('auth.demoHint')}
            </Text>
          </View>
          <OtpInput
            value={code}
            onChange={(v) => {
              setCode(v);
              if (v.length === 6) go(v);
            }}
            autoFocus
            error={!!error}
            accessibilityLabel={t('auth.codeLabel')}
          />
          <Button
            label={t('contract.signNow')}
            icon="draw-pen"
            size="lg"
            fullWidth
            loading={busy}
            disabled={code.length !== 6}
            onPress={() => go()}
          />
        </>
      )}
      {error && (
        <Text variant="label" color="error">
          {error}
        </Text>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  test: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
