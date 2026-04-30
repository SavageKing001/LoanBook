import React, { useState } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, Alert, ActivityIndicator, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import { saveSchedule } from '../utils/scheduleUtils';
import type { AppStackNav, AppStackRoute } from '../types/navigation';

const DURATION_UNITS = ['Days', 'Months', 'Years'];

type ToggleProps<T extends string> = {
  options: readonly T[];
  selected: T;
  onSelect: (value: T) => void;
};

function Toggle<T extends string>({ options, selected, onSelect }: ToggleProps<T>) {
  return (
    <View style={styles.toggleRow}>
      {options.map((opt) => (
        <TouchableOpacity key={opt} style={[styles.toggleBtn, selected === opt && styles.toggleBtnActive]} onPress={() => onSelect(opt)}>
          <Text style={[styles.toggleText, selected === opt && styles.toggleTextActive]}>{opt}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

function PillSelect<T extends string>({ options, selected, onSelect }: ToggleProps<T>) {
  return (
    <View style={styles.pillRow}>
      {options.map((opt) => (
        <TouchableOpacity key={opt} style={[styles.pill, selected === opt && styles.pillActive]} onPress={() => onSelect(opt)}>
          <Text style={[styles.pillText, selected === opt && styles.pillTextActive]}>{opt}</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

type Props = {
  navigation: AppStackNav<'EditLoan'>;
  route: AppStackRoute<'EditLoan'>;
};

export default function EditLoanScreen({ navigation, route }: Props) {
  const { loan } = route.params;
  const [loading, setLoading] = useState(false);
  const [borrowerName, setBorrowerName] = useState(loan.borrower_name || '');
  const [phone, setPhone] = useState(loan.phone || '');
  const [principal, setPrincipal] = useState(String(loan.principal || ''));
  const [interestRate, setInterestRate] = useState(String(loan.interest_rate || ''));
  const [frequency, setFrequency] = useState(loan.rate_frequency === 'yearly' ? 'Yearly' : 'Monthly');
  const [interestType, setInterestType] = useState(loan.interest_type === 'compound' ? 'Compound' : 'Simple');
  const [repayment, setRepayment] = useState(loan.repayment_type || 'Interest Only');
  const [duration, setDuration] = useState(loan.duration || '');
  const [durationUnit, setDurationUnit] = useState('Months');
  const [showDurationUnit, setShowDurationUnit] = useState(false);
  const [notes, setNotes] = useState(loan.notes || '');

  const saveChanges = async () => {
    if (!borrowerName || !principal || !interestRate) {
      Alert.alert('Missing Fields', 'Please fill in Borrower Name, Principal and Interest Rate.');
      return;
    }
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) {
        Alert.alert('Session', 'Please log in again.');
        return;
      }
      const { error } = await supabase
        .from('loans')
        .update({
          borrower_name: borrowerName,
          phone: phone || null,
          principal: parseFloat(principal),
          interest_rate: parseFloat(interestRate),
          interest_type: interestType.toLowerCase(),
          rate_frequency: frequency.toLowerCase(),
          repayment_type: repayment,
          duration: duration || null,
          notes: notes || null,
        })
        .eq('id', loan.id)
        .eq('user_id', user.id);

      if (error) throw error;
      await saveSchedule({
        id: loan.id,
        user_id: user.id,
        loan_type: loan.loan_type,
        start_date: loan.start_date,
        principal: parseFloat(principal),
        interest_rate: parseFloat(interestRate),
        interest_type: interestType.toLowerCase(),
        rate_frequency: frequency.toLowerCase(),
        repayment_type: repayment,
        duration: duration || null,
      });
      // Go back — LoanDetailScreen will reload fresh data via useFocusEffect
      navigation.goBack();
    } catch (e) {
      const message = e instanceof Error ? e.message : 'Unknown error';
      Alert.alert('Error saving', message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Edit Loan</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        <Text style={styles.label}>Borrower Name *</Text>
        <TextInput style={styles.input} placeholderTextColor={COLORS.muted} value={borrowerName} onChangeText={setBorrowerName} />

        <Text style={styles.label}>Borrower's Phone Number</Text>
        <TextInput style={styles.input} placeholderTextColor={COLORS.muted} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />

        <Text style={styles.label}>Principal Amount (₹) *</Text>
        <TextInput style={styles.input} placeholderTextColor={COLORS.muted} keyboardType="numeric" value={principal} onChangeText={setPrincipal} />

        <View style={styles.row}>
          <View style={styles.halfCol}>
            <Text style={styles.label}>Interest Rate (%) *</Text>
            <TextInput style={styles.input} placeholderTextColor={COLORS.muted} keyboardType="numeric" value={interestRate} onChangeText={setInterestRate} />
          </View>
          <View style={styles.halfCol}>
            <Text style={styles.label}>Frequency</Text>
            <Toggle options={['Monthly', 'Yearly']} selected={frequency} onSelect={setFrequency} />
          </View>
        </View>

        <Text style={styles.label}>Interest Type</Text>
        <Toggle options={['Simple', 'Compound']} selected={interestType} onSelect={setInterestType} />

        <Text style={styles.label}>Repayment Type</Text>
        <PillSelect options={['Interest Only', 'EMI', 'Lump Sum']} selected={repayment} onSelect={setRepayment} />

        <Text style={styles.label}>Duration (Optional)</Text>
        <View style={styles.durationRow}>
          <TextInput style={[styles.input, { flex: 1 }]} placeholderTextColor={COLORS.muted} keyboardType="numeric" value={duration} onChangeText={setDuration} />
          <TouchableOpacity style={styles.durationUnitBtn} onPress={() => setShowDurationUnit(true)}>
            <Text style={styles.durationUnitText}>{durationUnit}</Text>
            <Text style={{ color: COLORS.muted, fontSize: 10 }}>▾</Text>
          </TouchableOpacity>
        </View>

        <Modal visible={showDurationUnit} transparent animationType="fade">
          <TouchableOpacity style={styles.modalOverlay} onPress={() => setShowDurationUnit(false)}>
            <View style={styles.dropdownMenu}>
              {DURATION_UNITS.map(unit => (
                <TouchableOpacity key={unit} style={[styles.dropdownItem, durationUnit === unit && styles.dropdownItemActive]}
                  onPress={() => { setDurationUnit(unit); setShowDurationUnit(false); }}>
                  <Text style={[styles.dropdownText, durationUnit === unit && { color: COLORS.gold, fontWeight: '700' }]}>{unit}</Text>
                  {durationUnit === unit && <Text style={{ color: COLORS.gold }}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </Modal>

        <Text style={styles.label}>Notes</Text>
        <TextInput style={[styles.input, styles.textArea]} placeholderTextColor={COLORS.muted} multiline numberOfLines={3} value={notes} onChangeText={setNotes} />

        <TouchableOpacity style={[styles.saveBtn, loading && styles.saveBtnDisabled]} onPress={saveChanges} disabled={loading}>
          {loading ? <ActivityIndicator color="#000" /> : <Text style={styles.saveBtnText}>Save Changes ✓</Text>}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000000' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  backArrow: { color: COLORS.white, fontSize: 18 },
  headerTitle: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  container: { flex: 1, paddingHorizontal: 16, paddingTop: 20 },
  label: { color: COLORS.mutedLight, fontSize: 12, fontWeight: '600', letterSpacing: 0.6, marginBottom: 8, marginTop: 16 },
  input: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.cardBorder, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, color: COLORS.white, fontSize: 15 },
  textArea: { height: 90, textAlignVertical: 'top', paddingTop: 12 },
  row: { flexDirection: 'row', gap: 12 },
  halfCol: { flex: 1 },
  durationRow: { flexDirection: 'row', gap: 10 },
  durationUnitBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.cardBorder, borderRadius: 12, paddingHorizontal: 16, paddingVertical: 12, gap: 8, minWidth: 110 },
  durationUnitText: { color: COLORS.white, fontSize: 15, fontWeight: '600' },
  toggleRow: { flexDirection: 'row', backgroundColor: COLORS.card, borderRadius: 10, borderWidth: 1, borderColor: COLORS.cardBorder, overflow: 'hidden' },
  toggleBtn: { flex: 1, paddingVertical: 11, alignItems: 'center' },
  toggleBtnActive: { backgroundColor: COLORS.gold },
  toggleText: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  toggleTextActive: { color: '#000' },
  pillRow: { flexDirection: 'row', gap: 10 },
  pill: { flex: 1, paddingVertical: 11, borderRadius: 10, borderWidth: 1, borderColor: COLORS.cardBorder, alignItems: 'center', backgroundColor: COLORS.card },
  pillActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  pillText: { color: COLORS.muted, fontSize: 13, fontWeight: '600' },
  pillTextActive: { color: '#000' },
  saveBtn: { backgroundColor: COLORS.gold, borderRadius: 14, paddingVertical: 16, alignItems: 'center', marginTop: 28 },
  saveBtnDisabled: { opacity: 0.6 },
  saveBtnText: { color: '#000', fontSize: 16, fontWeight: '800' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'center', alignItems: 'center' },
  dropdownMenu: { backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.cardBorder, overflow: 'hidden', width: 200 },
  dropdownItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingVertical: 16, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder },
  dropdownItemActive: { backgroundColor: '#1A1A1A' },
  dropdownText: { color: COLORS.white, fontSize: 15 },
});