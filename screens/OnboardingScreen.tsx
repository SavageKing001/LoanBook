import React, { useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, Dimensions } from 'react-native';
import { COLORS } from '../constants/colors';
import type { RootStackNav } from '../types/navigation';

const { width } = Dimensions.get('window');

const slides = [
  { icon: '📒', title: 'Your Loan Book,', highlight: 'Digitised', subtitle: 'Track every loan you give in one place. Say goodbye to manual records and lost papers.' },
  { icon: '🔔', title: 'Never Miss an', highlight: 'Interest Date', subtitle: 'Get reminded automatically every month. Never forget a due date again.' },
  { icon: '📈', title: 'Know What', highlight: "You've Earned", subtitle: 'See all your interest income at a glance. Understand your full lending portfolio.' },
];

type Props = {
  navigation: RootStackNav<'Onboarding'>;
};

export default function OnboardingScreen({ navigation }: Props) {
  const [current, setCurrent] = useState(0);

  const next = () => {
    if (current < slides.length - 1) {
      setCurrent(current + 1);
    } else {
      navigation.replace('Login');
    }
  };

  const slide = slides[current];

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <TouchableOpacity style={styles.skipBtn} onPress={() => navigation.replace('Login')}>
          <Text style={styles.skipText}>Skip</Text>
        </TouchableOpacity>

        <View style={styles.illustrationArea}>
          <View style={styles.iconCircle}>
            <Text style={styles.iconText}>{slide.icon}</Text>
          </View>
        </View>

        <View style={styles.textArea}>
          <Text style={styles.title}>{slide.title}</Text>
          <Text style={styles.highlight}>{slide.highlight}</Text>
          <Text style={styles.subtitle}>{slide.subtitle}</Text>
        </View>

        <View style={styles.dotsRow}>
          {slides.map((_, i) => (
            <View key={i} style={[styles.dot, i === current && styles.dotActive]} />
          ))}
        </View>

        <TouchableOpacity style={styles.nextBtn} onPress={next}>
          <Text style={styles.nextBtnText}>
            {current === slides.length - 1 ? 'Get Started' : 'Next →'}
          </Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  container: { flex: 1, paddingHorizontal: 24, paddingTop: 20, alignItems: 'center' },
  skipBtn: { alignSelf: 'flex-end', paddingVertical: 8, paddingHorizontal: 4 },
  skipText: { color: COLORS.gold, fontSize: 14, fontWeight: '600' },
  illustrationArea: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  iconCircle: { width: 180, height: 180, borderRadius: 90, backgroundColor: COLORS.card, borderWidth: 2, borderColor: COLORS.gold + '40', alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 80 },
  textArea: { alignItems: 'center', paddingHorizontal: 16, marginBottom: 32 },
  title: { color: COLORS.white, fontSize: 28, fontWeight: '800', textAlign: 'center' },
  highlight: { color: COLORS.gold, fontSize: 28, fontWeight: '800', textAlign: 'center', marginBottom: 16 },
  subtitle: { color: COLORS.muted, fontSize: 15, textAlign: 'center', lineHeight: 24 },
  dotsRow: { flexDirection: 'row', gap: 8, marginBottom: 32 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.cardBorder },
  dotActive: { width: 24, backgroundColor: COLORS.gold },
  nextBtn: { backgroundColor: COLORS.gold, borderRadius: 14, paddingVertical: 16, paddingHorizontal: 40, width: '100%', alignItems: 'center', marginBottom: 20 },
  nextBtnText: { color: COLORS.bg, fontSize: 16, fontWeight: '800' },
});
