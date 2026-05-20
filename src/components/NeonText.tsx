import React from 'react';
import { Text, TextStyle, StyleSheet } from 'react-native';

interface Props {
  children: React.ReactNode;
  style?: TextStyle;
  color?: string;
  size?: number;
}

export default function NeonText({ children, style, color = '#00FFFF', size = 16 }: Props) {
  return (
    <Text style={[styles.base, { color, fontSize: size, textShadowColor: color }, style]}>
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: {
    fontFamily: 'monospace',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 10,
    letterSpacing: 2,
  },
});
