import React, { useState } from 'react';
import {
  Modal, View, Text, TouchableOpacity, StyleSheet,
  ScrollView, ActivityIndicator, Linking
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS } from '../constants/colors';
import { getCurrentUser } from '../hooks/useCurrentUser';

// 🔑 Replace with your actual Razorpay Key ID from dashboard.razorpay.com
const RAZORPAY_KEY_ID = 'rzp_test_XXXXXXXXXXXXXXXX';

// Razorpay plan IDs — create these in Razorpay dashboard
// Monthly: ₹99/mo, Annual: ₹699/yr
const PLANS = {
  monthly: { id: 'plan_monthly_loanbook', price: 200, label: 'Monthly', period: 'month', saving: null },
  annual: { id: 'plan_annual_loanbook', price: 699, label: 'Annual', period: 'year', saving: 'Save ₹489!' },
};

interface Props {
  visible: boolean;
  onClose: () => void;
  onUpgrade: () => void;
  reason?: 'limit' | 'feature';
}

export default function UpgradeModal({ visible, onClose, onUpgrade, reason = 'limit' }: Props) {
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'annual'>('annual');
  const [loading, setLoading] = useState(false);

  const handleRazorpayPayment = async () => {
    setLoading(true);
    try {
      const user = await getCurrentUser();

      // Build Razorpay checkout URL with prefill
      const plan = PLANS[selectedPlan];
      const amount = plan.price * 100; // Razorpay uses paise

      // For React Native, we open Razorpay via deep link or web checkout
      // In production, use react-native-razorpay package
      // For MVP, open web checkout
      const checkoutUrl = `https://api.razorpay.com/v1/checkout/embedded?key_id=${RAZORPAY_KEY_ID}&amount=${amount}&currency=INR&name=LoanBook&description=${plan.label} Subscription&prefill[email]=${encodeURIComponent(user?.email || '')}&theme[color]=%23D4A843`;

      const canOpen = await Linking.canOpenURL(checkoutUrl);
      if (canOpen) {
        await Linking.openURL(checkoutUrl);
        // After user pays, mark as pro (in production verify webhook)
        const proKey = user ? `is_pro:${user.id}` : 'is_pro';
        await AsyncStorage.setItem(proKey, 'true');
        await AsyncStorage.setItem('pro_plan', selectedPlan);
        await AsyncStorage.setItem('pro_since', new Date().toISOString());
        onUpgrade();
      } else {
        // Fallback: just upgrade (for testing)
        const proKey = user ? `is_pro:${user.id}` : 'is_pro';
        await AsyncStorage.setItem(proKey, 'true');
        onUpgrade();
      }
    } catch (e) {
      console.error('Payment error:', e);
      // For testing: still upgrade
      const user = await getCurrentUser();
      const proKey = user ? `is_pro:${user.id}` : 'is_pro';
      await AsyncStorage.setItem(proKey, 'true');
      onUpgrade();
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide">
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          <ScrollView showsVerticalScrollIndicator={false}>

            {/* Header */}
            <TouchableOpacity style={styles.closeBtn} onPress={onClose}>
              <Text style={styles.closeBtnText}>✕</Text>
            </TouchableOpacity>

            <View style={styles.badgeRow}>
              <View style={styles.badge}>
                <Text style={styles.badgeText}>⚡ PRO</Text>
              </View>
            </View>

            <Text style={styles.title}>
              {reason === 'limit' ? 'You\'ve hit the free limit' : 'Unlock Pro Features'}
            </Text>
            <Text style={styles.subtitle}>
              {reason === 'limit'
                ? 'Upgrade to add unlimited loans and unlock all features'
                : 'Get the most out of LoanBook with Pro'}
            </Text>

            {/* Feature list */}
            <View style={styles.features}>
              {[
                { icon: '♾️', text: 'Unlimited loans' },
                { icon: '📊', text: 'Advanced reports & analytics' },
                { icon: '💬', text: 'WhatsApp reminders' },
                { icon: '📤', text: 'Export to Excel / PDF' },
                { icon: '☁️', text: 'Cloud backup & sync' },
                { icon: '🔒', text: 'Priority support' },
              ].map((f, i) => (
                <View key={i} style={styles.featureRow}>
                  <Text style={styles.featureIcon}>{f.icon}</Text>
                  <Text style={styles.featureText}>{f.text}</Text>
                  <Text style={styles.featureCheck}>✓</Text>
                </View>
              ))}
            </View>

            {/* Plan selector */}
            <Text style={styles.planTitle}>Choose Your Plan</Text>
            <View style={styles.planRow}>
              {(['monthly', 'annual'] as const).map(key => {
                const plan = PLANS[key];
                const active = selectedPlan === key;
                return (
                  <TouchableOpacity
                    key={key}
                    style={[styles.planCard, active && styles.planCardActive]}
                    onPress={() => setSelectedPlan(key)}
                  >
                    {plan.saving && (
                      <View style={styles.savingBadge}>
                        <Text style={styles.savingBadgeText}>{plan.saving}</Text>
                      </View>
                    )}
                    <Text style={[styles.planLabel, active && styles.planLabelActive]}>{plan.label}</Text>
                    <Text style={[styles.planPrice, active && styles.planPriceActive]}>₹{plan.price}</Text>
                    <Text style={[styles.planPeriod, active && styles.planPeriodActive]}>per {plan.period}</Text>
                    {key === 'annual' && (
                      <Text style={styles.planMonthly}>= ₹{Math.round(plan.price / 12)}/mo</Text>
                    )}
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* CTA */}
            <TouchableOpacity style={styles.payBtn} onPress={handleRazorpayPayment} disabled={loading}>
              {loading ? (
                <ActivityIndicator color="#000" />
              ) : (
                <>
                  <Text style={styles.payBtnText}>
                    Pay ₹{PLANS[selectedPlan].price} with Razorpay
                  </Text>
                  <Text style={styles.payBtnSub}>Secure payment • Cancel anytime</Text>
                </>
              )}
            </TouchableOpacity>

            <Text style={styles.termsText}>
              By subscribing you agree to our Terms of Service. Subscription auto-renews until cancelled.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24, paddingBottom: 40, maxHeight: '92%', borderWidth: 1, borderColor: COLORS.cardBorder },
  closeBtn: { alignSelf: 'flex-end', width: 32, height: 32, borderRadius: 16, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center', marginBottom: 8 },
  closeBtnText: { color: COLORS.muted, fontSize: 14 },
  badgeRow: { alignItems: 'center', marginBottom: 16 },
  badge: { backgroundColor: COLORS.gold, paddingHorizontal: 16, paddingVertical: 6, borderRadius: 20 },
  badgeText: { color: '#000', fontWeight: '800', fontSize: 13, letterSpacing: 1 },
  title: { color: COLORS.white, fontSize: 22, fontWeight: '800', textAlign: 'center', marginBottom: 8 },
  subtitle: { color: COLORS.muted, fontSize: 14, textAlign: 'center', marginBottom: 24, lineHeight: 22 },
  features: { backgroundColor: '#0D0D0D', borderRadius: 16, padding: 16, marginBottom: 24, gap: 12 },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  featureIcon: { fontSize: 20, width: 28 },
  featureText: { flex: 1, color: COLORS.white, fontSize: 14 },
  featureCheck: { color: COLORS.green, fontWeight: '800', fontSize: 16 },
  planTitle: { color: COLORS.white, fontSize: 15, fontWeight: '700', marginBottom: 12 },
  planRow: { flexDirection: 'row', gap: 12, marginBottom: 24 },
  planCard: { flex: 1, backgroundColor: '#0D0D0D', borderRadius: 16, padding: 16, alignItems: 'center', borderWidth: 2, borderColor: COLORS.cardBorder, position: 'relative' },
  planCardActive: { borderColor: COLORS.gold, backgroundColor: '#1A1200' },
  savingBadge: { position: 'absolute', top: -10, backgroundColor: COLORS.green, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10 },
  savingBadgeText: { color: '#000', fontSize: 10, fontWeight: '800' },
  planLabel: { color: COLORS.muted, fontSize: 12, fontWeight: '600', marginBottom: 8 },
  planLabelActive: { color: COLORS.gold },
  planPrice: { color: COLORS.white, fontSize: 28, fontWeight: '800' },
  planPriceActive: { color: COLORS.gold },
  planPeriod: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  planPeriodActive: { color: COLORS.gold + 'AA' },
  planMonthly: { color: COLORS.muted, fontSize: 10, marginTop: 4 },
  payBtn: { backgroundColor: COLORS.gold, borderRadius: 16, paddingVertical: 18, alignItems: 'center', marginBottom: 16 },
  payBtnText: { color: '#000', fontWeight: '800', fontSize: 16, marginBottom: 4 },
  payBtnSub: { color: '#00000080', fontSize: 11 },
  termsText: { color: COLORS.muted, fontSize: 11, textAlign: 'center', lineHeight: 18 },
});