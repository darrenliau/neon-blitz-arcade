import React from 'react';
import { TouchableOpacity, StyleSheet, Text } from 'react-native';

interface Props {
  onPressIn: () => void;
  onPressOut: () => void;
}

export default function FireButton({ onPressIn, onPressOut }: Props) {
  return (
    <TouchableOpacity
      style={styles.button}
      onPressIn={onPressIn}
      onPressOut={onPressOut}
      activeOpacity={0.7}
    >
      <Text style={styles.label}>FIRE</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,0,85,0.3)',
    borderWidth: 3,
    borderColor: '#FF0055',
    justifyContent: 'center',
    alignItems: 'center',
  },
  label: {
    color: '#FF0055',
    fontFamily: 'monospace',
    fontWeight: 'bold',
    fontSize: 14,
    letterSpacing: 2,
  },
});
