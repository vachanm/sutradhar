import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { ArtFormIcon } from '@/components/motifs';
import { PressableScale } from '@/components/motion';
import { Button, Chip, Icon, Text, useToast } from '@/components/ui';
import { currentLanguage } from '@/i18n';
import { apiPost } from '@/lib/api';
import { friendlyError } from '@/lib/errors';
import { haptic } from '@/lib/haptics';
import { useArtForms } from '@/lib/queries';
import { colors, radius, spacing } from '@/lib/theme';
import type { ArtForm, ArtFormCategory } from '@/lib/types';

const CATEGORIES: ArtFormCategory[] = [
  'dance',
  'theatre',
  'martial',
  'music',
  'drums',
  'ritual',
  'puppetry',
  'story',
  'painting',
  'craft',
  'walk',
];

const MAX_RESULTS = 40;

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\p{L}\p{N}]+/gu, '');

type Props = {
  value: string[];
  onChange: (slugs: string[], picked?: ArtForm) => void;
  /** One art form (a show) or several (an artist's profile). */
  multiple?: boolean;
  max?: number;
  /** Shown first when nothing is typed (e.g. the artist's own forms). */
  suggested?: string[];
};

/**
 * Search ~140 Indian art forms by name or region, filter by kind, or add one that's missing.
 */
export function ArtFormPicker({ value, onChange, multiple, max = 6, suggested = [] }: Props) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const toast = useToast();
  const forms = useArtForms();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<ArtFormCategory | null>(null);
  const [adding, setAdding] = useState(false);
  const [addCat, setAddCat] = useState<ArtFormCategory>('dance');
  const [busy, setBusy] = useState(false);

  const all = useMemo(() => forms.data ?? [], [forms.data]);
  const bySlug = useMemo(() => new Map(all.map((f) => [f.slug, f])), [all]);
  const query = norm(q);
  const results = useMemo(() => {
    let list = all;
    if (cat) list = list.filter((f) => f.category === cat);
    if (query) {
      list = list
        .filter((f) => norm(f.name).includes(query) || norm(f.region ?? '').includes(query))
        .sort(
          (a, b) =>
            Number(!norm(a.name).startsWith(query)) - Number(!norm(b.name).startsWith(query)),
        );
    } else if (!cat) {
      const top = new Set([...value, ...suggested]);
      list = [...list].sort((a, b) => Number(!top.has(a.slug)) - Number(!top.has(b.slug)));
    }
    return list.slice(0, MAX_RESULTS);
  }, [all, cat, query, value, suggested]);
  const exact = !!query && all.some((f) => norm(f.name) === query);

  const pick = (f: ArtForm) => {
    haptic.tap();
    if (!multiple) return onChange([f.slug], f);
    if (value.includes(f.slug)) return onChange(value.filter((s) => s !== f.slug));
    if (value.length >= max)
      return toast.show({ message: t('artForms.max', { count: max }), icon: 'alert' });
    onChange([...value, f.slug], f);
  };

  const add = async () => {
    setBusy(true);
    try {
      const f = await apiPost<ArtForm>('/art-forms', {
        name: q.trim(),
        category: addCat,
        language: currentLanguage(),
      });
      await qc.invalidateQueries({ queryKey: ['art-forms'] });
      haptic.confirm();
      toast.show({ message: t('artForms.added', { name: f.name }), icon: 'check-circle' });
      setAdding(false);
      setQ('');
      onChange(multiple ? [...new Set([...value, f.slug])].slice(0, max) : [f.slug], f);
    } catch (e) {
      toast.show({ message: friendlyError(e, t), icon: 'alert' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm + 4 }}>
      {value.length > 0 && (
        <View style={styles.selected}>
          {value.map((s) => {
            const f = bySlug.get(s);
            return (
              <Chip
                key={s}
                label={f?.name ?? s}
                selected
                onPress={() => (multiple ? onChange(value.filter((x) => x !== s)) : undefined)}
              />
            );
          })}
        </View>
      )}

      <View style={styles.search}>
        <Icon name="magnify" size={22} color="body" />
        <TextInput
          value={q}
          onChangeText={(v) => {
            setQ(v);
            setAdding(false);
          }}
          placeholder={t('artForms.search', { count: Math.max(140, all.length) })}
          placeholderTextColor={colors.muted}
          style={styles.input}
          autoCorrect={false}
          accessibilityLabel={t('artForms.searchLabel')}
        />
        {q ? (
          <PressableScale
            onPress={() => setQ('')}
            hitSlop={10}
            accessibilityLabel={t('common.close')}>
            <Icon name="close-circle" size={20} color="muted" />
          </PressableScale>
        ) : null}
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.cats}>
        <Chip label={t('explore.all')} selected={!cat} onPress={() => setCat(null)} />
        {CATEGORIES.map((c) => (
          <Chip
            key={c}
            label={t(`artForms.cat.${c}`)}
            selected={cat === c}
            onPress={() => setCat(cat === c ? null : c)}
          />
        ))}
      </ScrollView>

      <View style={styles.list}>
        {results.map((f, i) => {
          const on = value.includes(f.slug);
          return (
            <PressableScale
              key={f.slug}
              scaleTo={0.98}
              onPress={() => pick(f)}
              accessibilityRole={multiple ? 'checkbox' : 'radio'}
              accessibilityState={multiple ? { checked: on } : { selected: on }}
              style={[styles.row, i > 0 && styles.divider, on && styles.rowOn]}>
              <View style={[styles.disc, on && { backgroundColor: colors.vermilion }]}>
                <ArtFormIcon slug={f.icon} size={22} color={on ? colors.white : colors.ink} />
              </View>
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong" numberOfLines={1}>
                  {f.name}
                </Text>
                <Text variant="caption" color="muted" numberOfLines={1}>
                  {[f.region, f.category ? t(`artForms.cat.${f.category}`) : null]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Icon
                name={on ? 'check-circle' : multiple ? 'plus-circle-outline' : 'circle-outline'}
                size={24}
                color={on ? 'vermilion' : 'muted'}
              />
            </PressableScale>
          );
        })}
        {results.length === 0 && (
          <View style={styles.row}>
            <Text variant="body" color="body">
              {t('artForms.noMatch')}
            </Text>
          </View>
        )}
      </View>

      {query.length >= 2 && !exact && (
        <View style={styles.addBox}>
          {!adding ? (
            <PressableScale
              onPress={() => setAdding(true)}
              accessibilityRole="button"
              style={styles.addRow}>
              <Icon name="plus-circle" size={24} color="vermilion" />
              <View style={{ flex: 1 }}>
                <Text variant="bodyStrong">{t('artForms.add', { name: q.trim() })}</Text>
                <Text variant="caption" color="body">
                  {t('artForms.addHint')}
                </Text>
              </View>
            </PressableScale>
          ) : (
            <View style={{ gap: spacing.sm }}>
              <Text variant="title">{t('artForms.kind')}</Text>
              <View style={styles.selected}>
                {CATEGORIES.map((c) => (
                  <Chip
                    key={c}
                    label={t(`artForms.cat.${c}`)}
                    selected={addCat === c}
                    onPress={() => setAddCat(c)}
                  />
                ))}
              </View>
              <Button
                label={t('artForms.add', { name: q.trim() })}
                icon="plus"
                fullWidth
                loading={busy}
                onPress={add}
              />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  selected: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 52,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.sand,
  },
  input: {
    flex: 1,
    minHeight: 50,
    fontSize: 16,
    color: colors.ink,
    fontFamily: 'DMSans_500Medium',
  },
  cats: { gap: spacing.sm, paddingRight: spacing.md },
  list: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.hairline,
    backgroundColor: colors.card,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowOn: { backgroundColor: colors.vermilionTint },
  divider: { borderTopWidth: 1, borderTopColor: colors.hairline },
  disc: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.sand,
    alignItems: 'center',
    justifyContent: 'center',
  },
  addBox: {
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.hairline,
    borderStyle: 'dashed',
    backgroundColor: colors.card,
  },
  addRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
});
