import { StyleSheet } from 'react-native';
import { COLORS } from './colors';

export const globalStyles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  neonText: {
    color: COLORS.primary,
    textShadowColor: COLORS.primary,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
  },
  surface: {
    backgroundColor: COLORS.border,
    borderColor: COLORS.border,
    borderWidth: 1,
    borderRadius: 8,
  },
});
