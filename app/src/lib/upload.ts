import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { apiUpload } from './api';

/** Pick (or take) a photo and shrink it for slow networks: ≤1280px, JPEG 70%. */
export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  const perm =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return null;
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [4, 3],
    quality: 1,
  };
  const res =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(opts)
      : await ImagePicker.launchImageLibraryAsync(opts);
  if (res.canceled || !res.assets[0]) return null;
  const ctx = ImageManipulator.manipulate(res.assets[0].uri).resize({ width: 1280 });
  const image = await ctx.renderAsync();
  const out = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return out.uri;
}

/** Upload a local JPEG to the backend (→ Supabase Storage); returns its public URL. */
export async function uploadPhoto(uri: string): Promise<string> {
  const res = await apiUpload<{ url: string }>('/media', {
    uri,
    name: 'photo.jpg',
    type: 'image/jpeg',
  });
  return res.url;
}
