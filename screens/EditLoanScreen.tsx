import React, { useState } from 'react';
import { StyleSheet, Text, View, ScrollView, TouchableOpacity, TextInput, ActivityIndicator, Modal } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import { saveSchedule } from '../utils/scheduleUtils';
import { CURRENCIES, getCurrencySymbol } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';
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
  const [currency, setCurrency] = useState(loan.currency || 'INR');
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
  const [pendingCurrency, setPendingCurrency] = useState<string | null>(null);
  const [validationError, setValidationError] = useState('');

  // Late fee — initialise from existing loan data
  const initialType = (loan.late_fee_type === 'flat' || loan.late_fee_type === 'percentage')
    ? loan.late_fee_type as 'flat' | 'percentage'
    : 'flat';
  const [lateFeeEnabled, setLateFeeEnabled] = useState(
    loan.late_fee_type === 'flat' || loan.late_fee_type === 'percentage'
  );
  const [lateFeeType, setLateFeeType] = useState<'flat' | 'percentage'>(initialType);
  const [lateFeeValue, setLateFeeValue] = useState(
    loan.late_fee_value ? String(loan.late_fee_value) : ''
  );

  const saveChanges = async () => {
    if (!borrowerName || !principal || !interestRate) {
      setValidationError('Please fill in all required fields (Name, Principal, Interest Rate).');
      return;
    }
    setLoading(true);
    try {
      const user = await getCurrentUser();
      if (!user) {
        setValidationError('Session expired. Please log in again.');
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
          currency,
          late_fee_type: lateFeeEnabled ? lateFeeType : 'none',
          late_fee_value: lateFeeEnabled ? (parseFloat(lateFeeValue) || 0) : 0,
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
      setValidationError(message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      {/* Validation error modal */}
      <Modal visible={!!validationError} transparent animationType="fade">
        <View style={styles.warnOverlay}>
          <View style={styles.warnBox}>
            <Text style={styles.warnTitle}>Missing Fields</Text>
            <Text style={styles.warnMessage}>{validationError}</Text>
            <View style={styles.warnBtns}>
              <TouchableOpacity style={styles.warnConfirm} onPress={() => setValidationError('')}>
                <Text style={styles.warnConfirmText}>OK</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{t('loan.edit_title')}</Text>
        <View style={{ width: 36 }} />
      </View>

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        <Text style={styles.label}>{t('loan.full_name')}</Text>
        <TextInput style={styles.input} placeholderTextColor={COLORS.muted} value={borrowerName} onChangeText={setBorrowerName} />

        <Text style={styles.label}>{t('loan.phone')}</Text>
        <TextInput style={styles.input} placeholderTextColor={COLORS.muted} keyboardType="phone-pad" value={phone} onChangeText={setPhone} />

        <Text style={styles.label}>{t('loan.principal')} ({getCurrencySymbol(currency)})</Text>
        <TextInput style={styles.input} placeholderTextColor={COLORS.muted} keyboardType="numeric" value={principal} onChangeText={setPrincipal} />

        <View style={styles.row}>
          <View style={styles.halfCol}>
            <Text style={styles.label}>{t('loan.interest_rate')}</Text>
            <TextInput style={styles.input} placeholderTextColor={COLORS.muted} keyboardType="numeric" value={interestRate} onChangeText={setInterestRate} />
          </View>
          <View style={styles.halfCol}>
            <Text style={styles.label}>{t('loan.rate_frequency')}</Text>
            <Toggle options={['Monthly', 'Yearly']} selected={frequency} onSelect={setFrequency} />
          </View>
        </View>

        <Text style={styles.label}>{t('loan.interest_type')}</Text>
        <Toggle options={['Simple', 'Compound']} selected={interestType} onSelect={setInterestType} />

        <Text style={styles.label}>{t('loan.repayment_type')}</Text>
        <PillSelect options={['Interest Only', 'EMI', 'Lump Sum']} selected={repayment} onSelect={setRepayment} />

        <Text style={styles.label}>{t('loan.duration')}</Text>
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

        {/* Currency Picker Modal */}
        <Modal visible={showCurrencyPicker} transparent animationType="slide">
          <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowCurrencyPicker(false)}>
            <View style={styles.currencySheet}>
              <Text style={styles.currencySheetTitle}>{t('loan.select_currency')}</Text>
              {CURRENCIES.map(cur => (
                <TouchableOpacity
                  key={cur.code}
                  style={[styles.currencyRow, cur.code === currency && styles.currencyRowActive]}
                  onPress={() => {
                    setShowCurrencyPicker(false);
                    if (cur.code !== currency) setPendingCurrency(cur.code);
                  }}
                >
                  <Text style={[styles.currencyRowSymbol, cur.code === currency && { color: COLORS.gold }]}>{cur.symbol}</Text>
                  <Text style={[styles.currencyRowCode, cur.code === currency && { color: COLORS.gold }]}>{cur.code}</Text>
                  <Text style={styles.currencyRowName}>{cur.name}</Text>
                  {cur.code === currency && <Text style={styles.currencyRowCheck}>✓</Text>}
                </TouchableOpacity>
              ))}
            </View>
          </TouchableOpacity>
        </Modal>

        {/* Currency Change Warning Modal */}
        <Modal visible={!!pendingCurrency} transparent animationType="fade">
          <View style={styles.warnOverlay}>
            <View style={styles.warnBox}>
              <Text style={styles.warnTitle}>{t('loan.currency_warning_title')}</Text>
              <Text style={styles.warnMessage}>{t('loan.currency_warning_msg')}</Text>
              <View style={styles.warnBtns}>
                <TouchableOpacity style={styles.warnCancel} onPress={() => setPendingCurrency(null)}>
                  <Text style={styles.warnCancelText}>{t('common.cancel')}</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.warnConfirm} onPress={() => { setCurrency(pendingCurrency!); setPendingCurrency(null); }}>
                  <Text style={styles.warnConfirmText}>{t('loan.currency_continue')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        <Text style={styles.label}>{t('loan.currency')}</Text>
        <TouchableOpacity style={[styles.input, styles.currencyBtn]} onPress={() => setShowCurrencyPicker(true)}>
          <Text style={styles.currencyBtnSymbol}>{getCurrencySymbol(currency)}</Text>
          <Text style={styles.currencyBtnCode}>{currency}</Text>
          <Text style={styles.currencyBtnName}>{CURRENCIES.find(c => c.code === currency)?.name || currency}</Text>
          <Text style={styles.currencyBtnChevron}>▾</Text>
        </TouchableOpacity>

        {/* ── Late Fee ── */}
        <Text style={styles.label}>LATE FEE</Text>
        <View style={styles.lateFeeCard}>
          <View style={styles.lateFeeToggleRow}>
            <Text style={styles.lateFeeToggleLabel}>Charge late fee on overdue payments</Text>
            <TouchableOpacity
              style={[styles.lateFeeToggle, lateFeeEnabled && styles.lateFeeToggleOn]}
              onPress={() => setLateFeeEnabled(v => !v)}
              activeOpacity={0.7}
            >
              <View style={[styles.lateFeeThumb, lateFeeEnabled && styles.lateFeeThumbOn]} />
            </TouchableOpacity>
          </View>

          {lateFeeEnabled && (
            <>
              <View style={styles.lateFeeDivider} />
              <Text style={[styles.label, { marginTop: 12, marginBottom: 8 }]}>FEE TYPE</Text>
              <View style={styles.toggleRow}>
                {(['flat', 'percentage'] as const).map(opt => (
                  <TouchableOpacity
                    key={opt}
                    style={[styles.toggleBtn, lateFeeType === opt && styles.toggleBtnActive]}
                    onPress={() => setLateFeeType(opt)}
                  >
                    <Text style={[styles.toggleText, lateFeeType === opt && styles.toggleTextActive]}>
                      {opt === 'flat' ? 'Flat / day' : '% / day'}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <Text style={[styles.label, { marginTop: 12, marginBottom: 8 }]}>AMOUNT</Text>
              <View style={styles.lateFeeAmountRow}>
                <Text style={styles.lateFeePrefix}>
                  {lateFeeType === 'flat' ? getCurrencySymbol(currency) : '%'}
                </Text>
                <TextInput
                  style={[styles.input, styles.lateFeeInput]}
                  placeholderTextColor={COLORS.muted}
                  keyboardType="numeric"
                  placeholder={lateFeeType === 'flat' ? 'e.g. 50' : 'e.g. 1.5'}
                  value={lateFeeValue}
                  onChangeText={setLateFeeValue}
                />
                <Text style={styles.lateFeeSuffix}>
                  {lateFeeType === 'flat' ? 'per day' : 'per day'}
                </Text>
              </View>
            </>
          )}
        </View>

        <Text style={styles.label}>{t('loan_detail.notes')}</Text>
        <TextInput style={[styles.input, styles.textArea]} placeholderTextColor={COLORS.muted} multiline numberOfLines={3} value={notes} onChangeText={setNotes} />

        <TouchableOpacity style={[styles.saveBtn, loading && styles.saveBtnDisabled]} onPress={saveChanges} disabled={loading}>
          {loading ? <ActivityIndicator color="#000" /> : <Text style={styles.saveBtnText}>{t('loan.save_changes')}</Text>}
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
  currencyBtn: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  currencyBtnSymbol: { color: COLORS.gold, fontSize: 18, fontWeight: '700', width: 28 },
  currencyBtnCode: { color: COLORS.white, fontSize: 15, fontWeight: '700', width: 40 },
  currencyBtnName: { flex: 1, color: COLORS.muted, fontSize: 14 },
  currencyBtnChevron: { color: COLORS.muted, fontSize: 12 },
  currencySheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, borderWidth: 1, borderColor: COLORS.cardBorder, marginTop: 'auto' },
  currencySheetTitle: { color: COLORS.white, fontSize: 16, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder },
  currencyRowActive: { backgroundColor: COLORS.gold + '18' },
  currencyRowSymbol: { color: COLORS.white, fontSize: 18, fontWeight: '700', width: 28 },
  currencyRowCode: { color: COLORS.white, fontSize: 14, fontWeight: '700', width: 40 },
  currencyRowName: { flex: 1, color: COLORS.muted, fontSize: 14 },
  currencyRowCheck: { color: COLORS.gold, fontSize: 16, fontWeight: '800' },
  warnOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  warnBox: { backgroundColor: COLORS.card, borderRadius: 20, padding: 24, width: '100%', borderWidth: 1, borderColor: COLORS.cardBorder },
  warnTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  warnMessage: { color: COLORS.muted, fontSize: 14, lineHeight: 22, marginBottom: 24 },
  warnBtns: { flexDirection: 'row', gap: 12 },
  warnCancel: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: '#1A1A1A', alignItems: 'center', borderWidth: 1, borderColor: COLORS.cardBorder },
  warnCancelText: { color: COLORS.white, fontWeight: '600' },
  warnConfirm: { flex: 1, paddingVertical: 14, borderRadius: 12, backgroundColor: COLORS.gold, alignItems: 'center' },
  warnConfirmText: { color: '#000', fontWeight: '800' },
  // Late fee
  lateFeeCard: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.cardBorder, borderRadius: 14, overflow: 'hidden', marginBottom: 4 },
  lateFeeToggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 14 },
  lateFeeToggleLabel: { color: COLORS.white, fontSize: 14, fontWeight: '600', flex: 1, marginRight: 12 },
  lateFeeToggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: '#333', justifyContent: 'center', paddingHorizontal: 2 },
  lateFeeToggleOn: { backgroundColor: COLORS.gold },
  lateFeeThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#666', alignSelf: 'flex-start' },
  lateFeeThumbOn: { backgroundColor: '#000', alignSelf: 'flex-end' },
  lateFeeDivider: { height: 1, backgroundColor: COLORS.cardBorder, marginHorizontal: 0 },
  lateFeeAmountRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 },
  lateFeePrefix: { color: COLORS.gold, fontSize: 18, fontWeight: '700', width: 24 },
  lateFeeSuffix: { color: COLORS.muted, fontSize: 13 },
  lateFeeInput: { flex: 1 },
});