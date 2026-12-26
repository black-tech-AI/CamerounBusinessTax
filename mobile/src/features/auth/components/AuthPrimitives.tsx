import React from 'react';
import {
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, radius, spacing } from '../../../theme';

export const AUTH_GRADIENTS = {
  screen: 'linear-gradient(135deg, #FFF5F7 0%, #FFF0F2 50%, #FFE9EC 100%)',
  primaryHeader: 'linear-gradient(135deg, #B90041 0%, #7A0028 100%)',
  brandLogo: 'linear-gradient(135deg, #E8325F 0%, #B90041 100%)',
} as const;

export function formatCameroonPhone(raw: string): string {
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00237')) digits = digits.slice(5);
  else if (digits.startsWith('237') && digits.length > 9) digits = digits.slice(3);
  else if (digits.startsWith('0') && digits.length === 10) digits = digits.slice(1);
  digits = digits.slice(0, 9);
  const parts = [
    digits.slice(0, 3),
    digits.slice(3, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ].filter(Boolean);
  return parts.join(' ');
}

interface AuthScreenShellProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  edges?: ('top' | 'right' | 'bottom' | 'left')[];
}

export const AuthScreenShell: React.FC<AuthScreenShellProps> = ({
  children,
  style,
  contentStyle,
  edges = ['top', 'bottom'],
}) => {
  return (
    <View style={[styles.root, style]}>
      <SafeAreaView style={styles.safeArea} edges={edges}>
        <View style={[styles.inner, contentStyle]}>{children}</View>
      </SafeAreaView>
    </View>
  );
};

interface AuthGradientHeaderProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

export const AuthGradientHeader: React.FC<AuthGradientHeaderProps> = ({
  children,
  style,
}) => {
  return <View style={[styles.header, style]}>{children}</View>;
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: COLORS.lightBackground,
    backgroundImage: AUTH_GRADIENTS.screen,
  },
  safeArea: {
    flex: 1,
  },
  inner: {
    flex: 1,
    width: '100%',
    maxWidth: 390,
    alignSelf: 'center',
  },
  header: {
    backgroundColor: COLORS.lightPrimary,
    backgroundImage: AUTH_GRADIENTS.primaryHeader,
    borderBottomLeftRadius: radius['2xl'],
    borderBottomRightRadius: radius['2xl'],
    paddingHorizontal: spacing.xl,
    paddingTop: spacing['2xl'],
    paddingBottom: spacing['2xl'],
    shadowColor: COLORS.lightShadow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 6,
  },
});

export const authCardShadow: ViewStyle = {
  shadowColor: COLORS.lightShadow,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.06,
  shadowRadius: 6,
  elevation: 2,
};

export const authButtonShadow: ViewStyle = {
  shadowColor: COLORS.lightShadow,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 0.14,
  shadowRadius: 10,
  elevation: 4,
};
