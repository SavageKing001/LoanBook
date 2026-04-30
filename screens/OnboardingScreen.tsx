import React from 'react';
import {
  StyleSheet, Text, View, TouchableOpacity,
  Dimensions, ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, {
  Defs, LinearGradient as SvgGradient, Stop, Rect, Ellipse,
} from 'react-native-svg';
import type { RootStackNav } from '../types/navigation';

const { width: W, height: H } = Dimensions.get('window');

const G = {
  bg: '#060E08',
  card: '#0F1E10',
  glass: 'rgba(255,255,255,0.05)',
  glassBorder: 'rgba(255,255,255,0.10)',
  green: '#22C55E',
  greenDim: '#16A34A',
  gold: '#D4A843',
  white: '#FFFFFF',
  muted: 'rgba(255,255,255,0.50)',
  dim: 'rgba(255,255,255,0.22)',
};

const AVATAR_COLORS = ['#D4A843', '#22C55E', '#3B82F6', '#A855F7', '#EF4444'];
const AVATAR_LABELS = ['R', 'A', 'M', 'S', 'P'];

function GradientBg() {
  return (
    <Svg width={W} height={H} style={StyleSheet.absoluteFill} pointerEvents="none">
      <Defs>
        <SvgGradient id="bg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#173D22" stopOpacity="1" />
          <Stop offset="0.45" stopColor="#0C1B0E" stopOpacity="1" />
          <Stop offset="1" stopColor="#060E08" stopOpacity="1" />
        </SvgGradient>
        <SvgGradient id="glow" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#2E6E45" stopOpacity="0.55" />
          <Stop offset="1" stopColor="#0C1B0E" stopOpacity="0" />
        </SvgGradient>
      </Defs>
      <Rect width={W} height={H} fill="url(#bg)" />
      <Ellipse cx={W * 0.65} cy={H * 0.12} rx={W * 0.55} ry={H * 0.18} fill="url(#glow)" />
    </Svg>
  );
}

type Props = { navigation: RootStackNav<'Onboarding'> };

export default function OnboardingScreen({ navigation }: Props) {
  const { top, bottom } = useSafeAreaInsets();

  const goLogin  = () => navigation.navigate('Login', { initialMode: 'login' });
  const goSignup = () => navigation.navigate('Login', { initialMode: 'signup' });

  return (
    <View style={styles.root}>
      <GradientBg />

      <ScrollView
        contentContainerStyle={[styles.scroll, { paddingTop: top + 16, paddingBottom: bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* ── Top bar ── */}
        <View style={styles.topBar}>
          <View style={styles.logoRow}>
            <Text style={styles.logoIcon}>📒</Text>
            <Text style={styles.logoText}>LoanBook</Text>
          </View>
          <TouchableOpacity onPress={goLogin} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
            <Text style={styles.skipText}>Skip</Text>
          </TouchableOpacity>
        </View>

        {/* ── Tag chip ── */}
        <View style={styles.tagChip}>
          <Text style={styles.tagDot}>✦</Text>
          <Text style={styles.tagText}> Secure, Simple, Smart Lending</Text>
        </View>

        {/* ── Hero headline ── */}
        <View style={styles.heroArea}>
          <Text style={styles.heroLine}>TRACK LOANS.</Text>
          <View style={styles.heroMiddle}>
            {/* Overlapping avatars */}
            <View style={styles.avatarStack}>
              {AVATAR_LABELS.map((lbl, i) => (
                <View
                  key={i}
                  style={[
                    styles.stackAvatar,
                    { backgroundColor: AVATAR_COLORS[i], marginLeft: i === 0 ? 0 : -10 },
                  ]}
                >
                  <Text style={styles.stackAvatarText}>{lbl}</Text>
                </View>
              ))}
            </View>
          </View>
          <Text style={styles.heroLine}>ALWAYS</Text>
          <Text style={[styles.heroLine, { color: G.green }]}>FIRST.</Text>
        </View>

        <Text style={styles.heroCopy}>
          Manage all your loans effortlessly with smart tools and clear insights.
        </Text>

        {/* ── Glass feature card ── */}
        <View style={styles.glassCard}>
          {/* Header row */}
          <View style={styles.glassCardRow}>
            <View style={styles.glassIconBox}>
              <Text style={styles.glassIcon}>₹</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.glassRowLabel}>Total Lent</Text>
              <Text style={styles.glassRowBig}>+₹5,00,000</Text>
            </View>
          </View>
          <View style={styles.glassDivider} />
          {/* Sub rows */}
          <View style={styles.glassSubRow}>
            <Text style={styles.glassSubLabel}>Interest / Month</Text>
            <Text style={[styles.glassSubValue, { color: G.green }]}>+₹10,000</Text>
          </View>
          <View style={styles.glassSubRow}>
            <Text style={styles.glassSubLabel}>Collected this month</Text>
            <Text style={[styles.glassSubValue, { color: G.green }]}>+₹8,500</Text>
          </View>
          <View style={styles.glassSubRow}>
            <Text style={styles.glassSubLabel}>Active Loans</Text>
            <Text style={styles.glassSubValue}>12 loans</Text>
          </View>
        </View>

        {/* ── Action buttons ── */}
        <View style={styles.btnStack}>
          <TouchableOpacity style={styles.loginBtn} onPress={goLogin} activeOpacity={0.85}>
            <Text style={styles.loginBtnText}>Log in</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.signupBtn} onPress={goSignup} activeOpacity={0.85}>
            <Text style={styles.signupBtnText}>Sign up</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.footer}>Your data is private and encrypted 🔒</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: G.bg },
  scroll: { paddingHorizontal: 24 },

  // Top bar
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 },
  logoRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  logoIcon: { fontSize: 22 },
  logoText: { color: G.white, fontSize: 18, fontWeight: '800', letterSpacing: 0.5 },
  skipText: { color: G.muted, fontSize: 14, fontWeight: '600' },

  // Tag chip
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: G.glass,
    borderWidth: 1,
    borderColor: G.glassBorder,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    marginBottom: 22,
  },
  tagDot: { color: G.green, fontSize: 11 },
  tagText: { color: G.muted, fontSize: 12, fontWeight: '600' },

  // Hero
  heroArea: { marginBottom: 14 },
  heroLine: { color: G.white, fontSize: 44, fontWeight: '900', letterSpacing: -1, lineHeight: 50 },
  heroMiddle: { flexDirection: 'row', alignItems: 'center', marginVertical: 6 },
  avatarStack: { flexDirection: 'row', alignItems: 'center', marginRight: 14 },
  stackAvatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: G.bg,
  },
  stackAvatarText: { color: '#fff', fontSize: 13, fontWeight: '800' },

  heroCopy: {
    color: G.muted,
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 28,
    maxWidth: W * 0.75,
  },

  // Glass card
  glassCard: {
    backgroundColor: G.glass,
    borderWidth: 1,
    borderColor: G.glassBorder,
    borderRadius: 20,
    padding: 18,
    marginBottom: 28,
  },
  glassCardRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 14 },
  glassIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: G.greenDim + '44',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: G.green + '44',
  },
  glassIcon: { color: G.green, fontSize: 20, fontWeight: '800' },
  glassRowLabel: { color: G.muted, fontSize: 12, marginBottom: 3 },
  glassRowBig: { color: G.white, fontSize: 22, fontWeight: '800' },
  glassDivider: { height: 1, backgroundColor: G.glassBorder, marginBottom: 14 },
  glassSubRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  glassSubLabel: { color: G.muted, fontSize: 13 },
  glassSubValue: { color: G.white, fontSize: 13, fontWeight: '700' },

  // Buttons
  btnStack: { gap: 12, marginBottom: 20 },
  loginBtn: {
    backgroundColor: G.white,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
  },
  loginBtnText: { color: '#000', fontSize: 16, fontWeight: '800' },
  signupBtn: {
    backgroundColor: G.glass,
    borderWidth: 1,
    borderColor: G.glassBorder,
    borderRadius: 16,
    paddingVertical: 17,
    alignItems: 'center',
  },
  signupBtnText: { color: G.white, fontSize: 16, fontWeight: '700' },

  footer: { color: G.dim, fontSize: 12, textAlign: 'center' },
});
