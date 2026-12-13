import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { IconButton, ReadAloudButton } from '@/components/ui';
import { useSpeaker } from '@/lib/voice';

/** Every artist screen: read this screen aloud + talk to Sutradhar (CLAUDE.md §4.1–4.2). */
export function AgentHeaderButtons({
  readAloud,
  mic = true,
  onMic,
}: {
  readAloud?: string;
  mic?: boolean;
  onMic?: () => void;
}) {
  const { t } = useTranslation();
  const speaker = useSpeaker();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {readAloud ? (
        <ReadAloudButton state={speaker.state} onPress={() => speaker.toggle(readAloud)} />
      ) : null}
      {mic && (
        <IconButton
          icon="microphone"
          variant="primary"
          accessibilityLabel={t('agent.talk')}
          onPress={onMic ?? (() => router.push('/agent?listen=1'))}
        />
      )}
    </View>
  );
}
