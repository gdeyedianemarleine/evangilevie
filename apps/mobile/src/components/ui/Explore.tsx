import React from 'react';
import { Text, View, StyleSheet, Pressable, ScrollView } from 'react-native';
import { ScreenContainer } from '../layout/ScreenContainer';
import { DetailHeader } from './Controls';
import { fonts } from '../../lib/theme';

export function Explore({
  title,
  children,
  scrollRef,
}: {
  title: string;
  children: React.ReactNode;
  scrollRef?: React.Ref<ScrollView>;
}) {
  return (
    <ScreenContainer scrollable withPadding={false} scrollRef={scrollRef}>
      <View style={s.page}>
        <DetailHeader title={title} fallbackHref="/public/discover" />
        {children}
      </View>
    </ScreenContainer>
  );
}
export function Picks({
  items,
  index,
  choose,
}: {
  items: readonly string[];
  index: number;
  choose: (i: number) => void;
}) {
  return (
    <View style={s.row}>
      {items.map((x, i) => (
        <Pressable
          key={x}
          onPress={() => choose(i)}
          accessibilityRole="button"
          accessibilityState={{ selected: i === index }}
          style={[s.pill, i === index && { backgroundColor: '#14213D' }]}
        >
          <Text style={[s.label, i === index && { color: 'white' }]}>{x}</Text>
        </Pressable>
      ))}
    </View>
  );
}
export const s = StyleSheet.create({
  page: {
    paddingHorizontal: 16,
    paddingBottom: 64,
    gap: 16,
    maxWidth: 700,
    width: '100%',
    alignSelf: 'center',
  },
  card: {
    gap: 12,
    padding: 16,
    backgroundColor: 'white',
    borderWidth: 1,
    borderColor: '#DDE5F3',
    borderRadius: 20,
  },
  band: { backgroundColor: '#14213D', padding: 19, borderRadius: 22, gap: 8 },
  gold: { fontSize: 13, letterSpacing: 1, color: '#FFDC91', fontFamily: fonts.extraBold },
  title: { fontSize: 24, lineHeight: 30, fontFamily: fonts.heading, color: 'white' },
  heading: { fontSize: 20, lineHeight: 27, fontFamily: fonts.heading, color: '#14213D' },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 24, color: '#304260' },
  label: { fontFamily: fonts.bold, fontSize: 15, color: '#204889' },
  error: { color: '#A52C42', fontFamily: fonts.bold, fontSize: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  pill: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: '#ECF2FF',
  },
});
