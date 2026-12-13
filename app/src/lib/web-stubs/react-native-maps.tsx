/** Web-only stand-in for react-native-maps (used for design previews in a browser; the app uses the real map). */
import type { ReactNode } from 'react';
import { View, type ViewStyle } from 'react-native';

export type Region = {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
};
export const PROVIDER_GOOGLE = 'google';

export default function MapView({ style, children }: { style?: ViewStyle; children?: ReactNode }) {
  return <View style={[{ backgroundColor: '#E8DCC8' }, style]}>{children}</View>;
}

export function Marker(_: { children?: ReactNode }) {
  return null;
}
