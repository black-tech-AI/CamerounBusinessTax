import type { TextStyle } from 'react-native';

/**
 * Typography tokens as style objects so screens can spread them directly,
 * e.g. `...typography.labelMd`. Font weights are used instead of bundled
 * font families so the app renders on every Expo runtime without extra fonts.
 */
export const typography = {
  displayLg: { fontSize: 36, lineHeight: 44, fontWeight: '700' },
  displayMd: { fontSize: 30, lineHeight: 38, fontWeight: '700' },
  headlineLg: { fontSize: 28, lineHeight: 36, fontWeight: '700' },
  headlineMd: { fontSize: 24, lineHeight: 32, fontWeight: '700' },
  headlineSm: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  titleLg: { fontSize: 20, lineHeight: 28, fontWeight: '600' },
  titleMd: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  titleSm: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  labelLg: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  labelMd: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  labelSm: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
  bodyLg: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  bodyMd: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  bodySm: { fontSize: 12, lineHeight: 18, fontWeight: '400' },
  monoMd: { fontSize: 14, lineHeight: 20, fontWeight: '600', letterSpacing: 1 },
  monoSm: { fontSize: 11, lineHeight: 16, fontWeight: '500', letterSpacing: 0.5 },
} satisfies Record<string, TextStyle>;
