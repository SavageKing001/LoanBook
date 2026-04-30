import React, { useRef, useCallback } from 'react';
import { Animated, View, StyleSheet, Dimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, {
  Defs, RadialGradient, LinearGradient as SvgGradient,
  Stop, Rect, Ellipse,
} from 'react-native-svg';
import { useTheme } from '../contexts/ThemeContext';

const { width: W, height: H } = Dimensions.get('window');

// ─── Home screen gradient (unchanged) ────────────────────────────────────────

function DarkGradient() {
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <SvgGradient id="tswBgD" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0"    stopColor="#071A0D" stopOpacity="1" />
          <Stop offset="0.30" stopColor="#020A04" stopOpacity="1" />
          <Stop offset="1"    stopColor="#000000" stopOpacity="1" />
        </SvgGradient>
        <RadialGradient id="tswG1" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0"   stopColor="#16A34A" stopOpacity="0.82" />
          <Stop offset="0.5" stopColor="#16A34A" stopOpacity="0.30" />
          <Stop offset="1"   stopColor="#16A34A" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="tswG2" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#22C55E" stopOpacity="0.52" />
          <Stop offset="1" stopColor="#22C55E" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="tswG3" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#10B981" stopOpacity="0.28" />
          <Stop offset="1" stopColor="#10B981" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="tswG4" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#D4A843" stopOpacity="0.15" />
          <Stop offset="1" stopColor="#D4A843" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width={W} height={H} fill="url(#tswBgD)" />
      <Ellipse cx={W * 0.55} cy={H * -0.03} rx={W * 0.76} ry={H * 0.30} fill="url(#tswG1)" />
      <Ellipse cx={W * 0.02} cy={H * 0.11} rx={W * 0.52} ry={H * 0.20} fill="url(#tswG2)" />
      <Ellipse cx={W * 0.10} cy={H * 0.90} rx={W * 0.50} ry={H * 0.18} fill="url(#tswG3)" />
      <Ellipse cx={W * 0.92} cy={H * 0.85} rx={W * 0.38} ry={H * 0.13} fill="url(#tswG4)" />
    </Svg>
  );
}

function LightGradient() {
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <SvgGradient id="tswBgL" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0"    stopColor="#D4EDDA" stopOpacity="1" />
          <Stop offset="0.45" stopColor="#F0F9F1" stopOpacity="1" />
          <Stop offset="1"    stopColor="#FAFFFE" stopOpacity="1" />
        </SvgGradient>
        <RadialGradient id="tswO1L" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#4ADE80" stopOpacity="0.28" />
          <Stop offset="1" stopColor="#4ADE80" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="tswO2L" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#A7F3D0" stopOpacity="0.22" />
          <Stop offset="1" stopColor="#A7F3D0" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width={W} height={H} fill="url(#tswBgL)" />
      <Ellipse cx={W * 0.82} cy={H * 0.08} rx={W * 0.55} ry={H * 0.18} fill="url(#tswO1L)" />
      <Ellipse cx={W * 0.18} cy={H * 0.88} rx={W * 0.48} ry={H * 0.16} fill="url(#tswO2L)" />
    </Svg>
  );
}

// ─── Intense variant — for all non-home screens ───────────────────────────────
// Larger ellipses + boosted opacities so the color punches through card overlays.

function DarkGradientIntense() {
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        {/* Same dark base */}
        <SvgGradient id="tswiBase" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0"    stopColor="#071A0D" stopOpacity="1" />
          <Stop offset="0.35" stopColor="#020A04" stopOpacity="1" />
          <Stop offset="1"    stopColor="#000000" stopOpacity="1" />
        </SvgGradient>
        {/* Top green bloom — full brightness, bigger spread */}
        <RadialGradient id="tswiG1" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0"    stopColor="#16A34A" stopOpacity="1" />
          <Stop offset="0.45" stopColor="#16A34A" stopOpacity="0.50" />
          <Stop offset="1"    stopColor="#16A34A" stopOpacity="0" />
        </RadialGradient>
        {/* Upper-left vivid green */}
        <RadialGradient id="tswiG2" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#22C55E" stopOpacity="0.76" />
          <Stop offset="1" stopColor="#22C55E" stopOpacity="0" />
        </RadialGradient>
        {/* Bottom-left emerald — much more visible */}
        <RadialGradient id="tswiG3" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#10B981" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#10B981" stopOpacity="0" />
        </RadialGradient>
        {/* Bottom-right gold — clearly visible */}
        <RadialGradient id="tswiG4" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#D4A843" stopOpacity="0.38" />
          <Stop offset="1" stopColor="#D4A843" stopOpacity="0" />
        </RadialGradient>
        {/* Extra mid-screen green depth */}
        <RadialGradient id="tswiG5" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#15803D" stopOpacity="0.22" />
          <Stop offset="1" stopColor="#15803D" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      {/* Base */}
      <Rect width={W} height={H} fill="url(#tswiBase)" />
      {/* Top centre green — larger ellipse, fully saturated */}
      <Ellipse cx={W * 0.54} cy={H * -0.02} rx={W * 0.92} ry={H * 0.40} fill="url(#tswiG1)" />
      {/* Upper-left vivid green */}
      <Ellipse cx={W * 0.01} cy={H * 0.10} rx={W * 0.65} ry={H * 0.26} fill="url(#tswiG2)" />
      {/* Bottom-left emerald */}
      <Ellipse cx={W * 0.06} cy={H * 0.92} rx={W * 0.68} ry={H * 0.28} fill="url(#tswiG3)" />
      {/* Bottom-right gold */}
      <Ellipse cx={W * 0.96} cy={H * 0.90} rx={W * 0.56} ry={H * 0.25} fill="url(#tswiG4)" />
      {/* Mid-left subtle depth */}
      <Ellipse cx={W * 0.00} cy={H * 0.52} rx={W * 0.40} ry={H * 0.22} fill="url(#tswiG5)" />
    </Svg>
  );
}

function LightGradientIntense() {
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <SvgGradient id="tswiBgL" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0"    stopColor="#B8DFBF" stopOpacity="1" />
          <Stop offset="0.40" stopColor="#E8F5EA" stopOpacity="1" />
          <Stop offset="1"    stopColor="#F5FDF6" stopOpacity="1" />
        </SvgGradient>
        <RadialGradient id="tswiO1L" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#22C55E" stopOpacity="0.42" />
          <Stop offset="1" stopColor="#22C55E" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="tswiO2L" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#86EFAC" stopOpacity="0.38" />
          <Stop offset="1" stopColor="#86EFAC" stopOpacity="0" />
        </RadialGradient>
        <RadialGradient id="tswiO3L" cx="0.5" cy="0.5" r="0.5">
          <Stop offset="0" stopColor="#D97706" stopOpacity="0.18" />
          <Stop offset="1" stopColor="#D97706" stopOpacity="0" />
        </RadialGradient>
      </Defs>
      <Rect width={W} height={H} fill="url(#tswiBgL)" />
      <Ellipse cx={W * 0.80} cy={H * 0.06} rx={W * 0.68} ry={H * 0.24} fill="url(#tswiO1L)" />
      <Ellipse cx={W * 0.10} cy={H * 0.90} rx={W * 0.62} ry={H * 0.22} fill="url(#tswiO2L)" />
      <Ellipse cx={W * 0.95} cy={H * 0.88} rx={W * 0.48} ry={H * 0.20} fill="url(#tswiO3L)" />
    </Svg>
  );
}

// ─── Public exports ───────────────────────────────────────────────────────────

/** Standalone gradient for non-tab screens (AddLoan, etc.) */
export function GradientBackground({ intense = false }: { intense?: boolean }) {
  const { isDark } = useTheme();
  if (isDark) return intense ? <DarkGradientIntense /> : <DarkGradient />;
  return intense ? <LightGradientIntense /> : <LightGradient />;
}

/**
 * Wraps every tab screen with gradient background + enter animation.
 * Pass intense={true} on all screens except Home.
 */
export default function TabScreenWrapper({
  children,
  intense = false,
}: {
  children: React.ReactNode;
  intense?: boolean;
}) {
  const { isDark } = useTheme();

  const opacity    = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(14)).current;

  useFocusEffect(
    useCallback(() => {
      opacity.setValue(0);
      translateY.setValue(14);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 320, useNativeDriver: true }),
        Animated.spring(translateY, { toValue: 0, damping: 22, stiffness: 180, useNativeDriver: true }),
      ]).start();
    }, []),
  );

  const Gradient = isDark
    ? (intense ? DarkGradientIntense : DarkGradient)
    : (intense ? LightGradientIntense : LightGradient);

  return (
    <View style={[styles.root, { backgroundColor: isDark ? '#000000' : '#E8F5EA' }]}>
      <Gradient />
      <Animated.View style={[styles.content, { opacity, transform: [{ translateY }] }]}>
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1 },
  content: { flex: 1, backgroundColor: 'transparent' },
});
