import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { BottomSheet, Button } from '@/components/ui';

type Mode = 'date' | 'time';
type Req = { mode: Mode; value: Date; min?: Date; max?: Date; onPick: (d: Date) => void };

/**
 * The phone's own calendar / clock: Android opens its dialog, iOS shows a spinner in a sheet.
 * Render `element` once in the screen.
 */
export function useDateTimePicker() {
  const { t } = useTranslation();
  const [ios, setIos] = useState<(Req & { temp: Date }) | null>(null);

  const open = (r: Req) => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: r.value,
        mode: r.mode,
        is24Hour: false,
        minimumDate: r.min,
        maximumDate: r.max,
        onChange: (e, d) => {
          if (e.type === 'set' && d) r.onPick(d);
        },
      });
    } else if (Platform.OS === 'ios') {
      setIos({ ...r, temp: r.value });
    }
  };

  const element = (
    <BottomSheet visible={!!ios} onClose={() => setIos(null)}>
      {ios && (
        <>
          <DateTimePicker
            value={ios.temp}
            mode={ios.mode}
            display="spinner"
            minimumDate={ios.min}
            maximumDate={ios.max}
            onChange={(_, d) => d && setIos({ ...ios, temp: d })}
          />
          <Button
            label={t('common.done')}
            size="lg"
            fullWidth
            onPress={() => {
              ios.onPick(ios.temp);
              setIos(null);
            }}
          />
        </>
      )}
    </BottomSheet>
  );

  return { open, element };
}
