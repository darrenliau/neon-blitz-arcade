import React, { useRef, useState } from 'react';
import { View, PanResponder, StyleSheet } from 'react-native';

const JOYSTICK_RADIUS = 50;
const KNOB_RADIUS = 22;

interface Props {
  onMove: (dx: number, dy: number, angle: number) => void;
  onRelease: () => void;
}

export default function Joystick({ onMove, onRelease }: Props) {
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderMove: (_, gesture) => {
        const rawX = gesture.dx;
        const rawY = gesture.dy;
        const distance = Math.sqrt(rawX * rawX + rawY * rawY);
        const clampedDist = Math.min(distance, JOYSTICK_RADIUS);
        const angle = Math.atan2(rawY, rawX);
        const normX = (clampedDist / JOYSTICK_RADIUS) * Math.cos(angle);
        const normY = (clampedDist / JOYSTICK_RADIUS) * Math.sin(angle);
        setKnobPos({ x: normX * JOYSTICK_RADIUS, y: normY * JOYSTICK_RADIUS });
        onMove(normX, normY, angle);
      },
      onPanResponderRelease: () => {
        setKnobPos({ x: 0, y: 0 });
        onRelease();
      },
      onPanResponderTerminate: () => {
        setKnobPos({ x: 0, y: 0 });
        onRelease();
      },
    })
  ).current;

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      <View style={styles.base} />
      <View style={[styles.knob, { transform: [{ translateX: knobPos.x }, { translateY: knobPos.y }] }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: JOYSTICK_RADIUS * 2,
    height: JOYSTICK_RADIUS * 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  base: {
    position: 'absolute',
    width: JOYSTICK_RADIUS * 2,
    height: JOYSTICK_RADIUS * 2,
    borderRadius: JOYSTICK_RADIUS,
    backgroundColor: 'rgba(0,255,255,0.1)',
    borderWidth: 2,
    borderColor: 'rgba(0,255,255,0.4)',
  },
  knob: {
    width: KNOB_RADIUS * 2,
    height: KNOB_RADIUS * 2,
    borderRadius: KNOB_RADIUS,
    backgroundColor: 'rgba(0,255,255,0.7)',
    borderWidth: 2,
    borderColor: '#00FFFF',
  },
});
