import { Platform, type TextStyle } from 'react-native';

export const monoFontFamily = Platform.select({
  ios: 'Menlo',
  android: 'monospace',
  default: 'monospace',
});

export const typography = {
  body: 14,
  title: 20,
  displayMd: { fontSize: 36, lineHeight: 44, letterSpacing: -0.5, fontWeight: '700' } as TextStyle,
  displayMdMobile: { fontSize: 28, lineHeight: 36, letterSpacing: -0.25, fontWeight: '700' } as TextStyle,
  headlineLg: { fontSize: 28, lineHeight: 36, letterSpacing: -0.3, fontWeight: '700' } as TextStyle,
  headlineMd: { fontSize: 22, lineHeight: 28, letterSpacing: -0.2, fontWeight: '600' } as TextStyle,
  headlineSm: { fontSize: 18, lineHeight: 24, letterSpacing: 0, fontWeight: '600' } as TextStyle,
  titleMd: { fontSize: 15, lineHeight: 22, letterSpacing: 0, fontWeight: '600' } as TextStyle,
  bodyLg: { fontSize: 15, lineHeight: 22, letterSpacing: 0, fontWeight: '400' } as TextStyle,
  bodyMd: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: '400' } as TextStyle,
  bodySm: { fontSize: 12, lineHeight: 16, letterSpacing: 0, fontWeight: '400' } as TextStyle,
  labelLg: { fontSize: 14, lineHeight: 20, letterSpacing: 0, fontWeight: '600' } as TextStyle,
  labelMd: { fontSize: 12, lineHeight: 16, letterSpacing: 0.2, fontWeight: '600' } as TextStyle,
  labelSm: { fontSize: 11, lineHeight: 14, letterSpacing: 0.3, fontWeight: '600' } as TextStyle,
  monoMd: { fontSize: 13, lineHeight: 18, letterSpacing: 0, fontWeight: '500', fontFamily: monoFontFamily } as TextStyle,
  monoSm: { fontSize: 12, lineHeight: 16, letterSpacing: 0, fontWeight: '400', fontFamily: monoFontFamily } as TextStyle,
} as const;
