import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  TextInput, Modal, ActivityIndicator, KeyboardAvoidingView, Platform, Dimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { saveSchedule } from '../utils/scheduleUtils';
import { useFreemium, FREE_LOAN_LIMIT } from '../hooks/useFreemium';
import { getCurrentUser } from '../hooks/useCurrentUser';
import UpgradeModal from '../components/UpgradeModal';
import { GradientBackground } from '../components/TabScreenWrapper';
import { useTheme } from '../contexts/ThemeContext';

const COUNTRY_CODES = [
  { code: '+91', flag: '🇮🇳', name: 'India', maxLen: 10 },
  { code: '+1', flag: '🇺🇸', name: 'USA', maxLen: 10 },
  { code: '+65', flag: '🇸🇬', name: 'Singapore', maxLen: 8 },
  { code: '+971', flag: '🇦🇪', name: 'UAE', maxLen: 9 },
  { code: '+44', flag: '🇬🇧', name: 'UK', maxLen: 10 },
  { code: '+60', flag: '🇲🇾', name: 'Malaysia', maxLen: 10 },
];

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const LOAN_TYPES = [
  { key: 'loan', label: 'Personal Loan', icon: '💵' },
  { key: 'rental', label: 'Property Rental', icon: '🏠' },
  { key: 'business', label: 'Business Loan', icon: '💼' },
];

function KAVWrapper({ children }: { children: React.ReactNode }) {
  if (Platform.OS === 'web') return <>{children}</>;
  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
    >
      {children}
    </KeyboardAvoidingView>
  );
}

export default function AddLoanScreen({ navigation }: any) {
  const { isDark, theme: T } = useTheme();
  const { bottom: bottomInset } = useSafeAreaInsets();
  const { canAddLoan, loansRemaining, isPro, upgradeToPro, refresh } = useFreemium();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [gateChecked, setGateChecked] = useState(false);

  const [loanType, setLoanType] = useState<'loan' | 'rental' | 'business'>('loan');

  const [borrowerName, setBorrowerName] = useState('');
  const [selectedCountry, setSelectedCountry] = useState(COUNTRY_CODES[0]);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [principal, setPrincipal] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [interestType, setInterestType] = useState('simple');
  const [rateFrequency, setRateFrequency] = useState('monthly');
  const [repaymentType, setRepaymentType] = useState('Interest Only');
  const [duration, setDuration] = useState('');
  const [durationUnit, setDurationUnit] = useState('Months');

  const [propertyAddress, setPropertyAddress] = useState('');
  const [monthlyRent, setMonthlyRent] = useState('');
  const [deposit, setDeposit] = useState('');
  const [rentFrequency, setRentFrequency] = useState('Monthly');

  const today = new Date();
  const [startDay, setStartDay] = useState(today.getDate());
  const [startMonth, setStartMonth] = useState(today.getMonth());
  const [startYear, setStartYear] = useState(today.getFullYear());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showCountryPicker, setShowCountryPicker] = useState(false);

  useEffect(() => { refresh().then(() => setGateChecked(true)); }, []);
  useEffect(() => { if (gateChecked && !canAddLoan) setShowUpgrade(true); }, [gateChecked, canAddLoan]);

  const handleUpgrade = async () => { await upgradeToPro(); setShowUpgrade(false); };
  const handleUpgradeClose = () => { setShowUpgrade(false); if (!canAddLoan) navigation.goBack(); };

  const handleSave = async () => {
    if (!canAddLoan) { setShowUpgrade(true); return; }
    if (!borrowerName.trim()) { setError(loanType === 'rental' ? 'Tenant name is required' : 'Borrower name is required'); return; }
    if (loanType === 'rental') {
      if (!monthlyRent || isNaN(Number(monthlyRent))) { setError('Enter a valid monthly rent'); return; }
    } else {
      if (!principal || isNaN(Number(principal))) { setError('Enter a valid principal amount'); return; }
      if (!interestRate || isNaN(Number(interestRate))) { setError('Enter a valid interest rate'); return; }
    }

    setSaving(true);
    setError('');
    try {
      const user = await getCurrentUser();
      if (!user) { setError('Please log in again.'); return; }
      const startDate = `${startYear}-${String(startMonth + 1).padStart(2, '0')}-${String(startDay).padStart(2, '0')}`;
      const fullPhone = phone.trim() ? `${selectedCountry.code}${phone.trim()}` : '';

      let insertData: any = {
        borrower_name: borrowerName.trim(),
        phone: fullPhone,
        start_date: startDate,
        notes: notes.trim() || null,
        status: 'active',
        user_id: user.id,
        loan_type: loanType,
      };

      if (loanType === 'rental') {
        insertData = {
          ...insertData,
          principal: Number(deposit) || 0,
          interest_rate: Number(monthlyRent),
          interest_type: 'rental',
          rate_frequency: rentFrequency.toLowerCase(),
          repayment_type: 'Rental',
          duration: duration ? `${duration} ${durationUnit}` : null,
          property_address: propertyAddress.trim() || null,
        };
      } else {
        insertData = {
          ...insertData,
          principal: Number(principal),
          interest_rate: Number(interestRate),
          interest_type: interestType,
          rate_frequency: rateFrequency,
          repayment_type: repaymentType,
          duration: duration ? `${duration} ${durationUnit}` : null,
        };
      }

      const { data: inserted, error: err } = await supabase.from('loans').insert([insertData]).select();
      if (err) throw err;
      const newLoan = inserted?.[0];
      if (newLoan) await saveSchedule(newLoan);
      navigation.goBack();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const dateLabel = `${String(startDay).padStart(2, '0')} ${MONTHS[startMonth]} ${startYear}`;
  const isRental = loanType === 'rental';

  return (
    <View style={[s.root, { backgroundColor: isDark ? '#000000' : '#E8F5EA' }, Platform.OS === 'web' && { height: Dimensions.get('window').height }]}>
      {/* Gradient background layer */}
      <GradientBackground intense />

      <UpgradeModal visible={showUpgrade} onClose={handleUpgradeClose} onUpgrade={handleUpgrade} reason="limit" />

      {/* Header */}
      <View style={[s.header, { borderBottomColor: T.cardBorder }]}>
        <TouchableOpacity style={[s.backBtn, { backgroundColor: T.card, borderColor: T.cardBorder }]} onPress={() => navigation.goBack()}>
          <Text style={[s.backArrow, { color: T.text }]}>←</Text>
        </TouchableOpacity>
        <Text style={[s.headerTitle, { color: T.text }]}>New Entry</Text>
        <TouchableOpacity style={[s.saveBtn, { backgroundColor: T.gold }]} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator size="small" color="#000" /> : <Text style={s.saveBtnText}>Save</Text>}
        </TouchableOpacity>
      </View>

      {!isPro && canAddLoan && (
        <TouchableOpacity style={[s.freemiumBanner, { backgroundColor: T.gold + '18', borderBottomColor: T.gold + '40' }]} onPress={() => setShowUpgrade(true)}>
          <Text style={[s.freemiumBannerText, { color: T.gold }]}>
            {loansRemaining === 1 ? '⚠️ Last free slot!' : `📊 ${loansRemaining} of ${FREE_LOAN_LIMIT} free slots remaining`}
          </Text>
          <Text style={[s.freemiumBannerCta, { color: T.gold }]}>Upgrade ›</Text>
        </TouchableOpacity>
      )}

      {error ? (
        <TouchableOpacity style={s.errorBanner} onPress={() => setError('')}>
          <Text style={s.errorBannerText}>⚠️ {error} (tap to dismiss)</Text>
        </TouchableOpacity>
      ) : null}

      <KAVWrapper>
        <ScrollView
          style={s.scrollView}
          contentContainerStyle={[s.scrollContent, { paddingBottom: bottomInset + 120, minHeight: '100%' }]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >

          {/* TYPE SELECTOR */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>TYPE</Text>
          <View style={s.typeRow}>
            {LOAN_TYPES.map(t => (
              <TouchableOpacity
                key={t.key}
                style={[s.typeCard, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }, loanType === t.key && { borderColor: T.gold, backgroundColor: T.gold + '18' }]}
                onPress={() => setLoanType(t.key as any)}
              >
                <Text style={s.typeIcon}>{t.icon}</Text>
                <Text style={[s.typeLabel, { color: T.textMuted }, loanType === t.key && { color: T.gold }]}>{t.label}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* BORROWER / TENANT INFO */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>{isRental ? 'TENANT INFO' : 'BORROWER INFO'}</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <TextInput
              style={[s.input, { color: T.text }]}
              placeholder={isRental ? 'Tenant Full Name *' : 'Full Name *'}
              placeholderTextColor={T.textMuted}
              value={borrowerName}
              onChangeText={setBorrowerName}
            />
            <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
            <View style={s.phoneRow}>
              <TouchableOpacity style={[s.countryBtn, { borderRightColor: T.divider }]} onPress={() => setShowCountryPicker(true)}>
                <Text style={s.countryFlag}>{selectedCountry.flag}</Text>
                <Text style={[s.countryCode, { color: T.text }]}>{selectedCountry.code}</Text>
                <Text style={[s.countryChevron, { color: T.textMuted }]}>▾</Text>
              </TouchableOpacity>
              <TextInput
                style={[s.phoneInput, { color: T.text }]}
                placeholder="Phone number"
                placeholderTextColor={T.textMuted}
                value={phone}
                onChangeText={setPhone}
                keyboardType="phone-pad"
                maxLength={selectedCountry.maxLen}
              />
            </View>
          </View>

          {/* RENTAL FIELDS */}
          {isRental && (
            <>
              <Text style={[s.sectionLabel, { color: T.textMuted }]}>PROPERTY DETAILS</Text>
              <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                <TextInput
                  style={[s.input, { color: T.text }]}
                  placeholder="Property Address (optional)"
                  placeholderTextColor={T.textMuted}
                  value={propertyAddress}
                  onChangeText={setPropertyAddress}
                />
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <View style={s.inputRow}>
                  <Text style={[s.inputPrefix, { color: T.textMuted }]}>₹</Text>
                  <TextInput
                    style={[s.inputInner, { color: T.text }]}
                    placeholder="Monthly Rent *"
                    placeholderTextColor={T.textMuted}
                    value={monthlyRent}
                    onChangeText={setMonthlyRent}
                    keyboardType="numeric"
                  />
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <View style={s.inputRow}>
                  <Text style={[s.inputPrefix, { color: T.textMuted }]}>₹</Text>
                  <TextInput
                    style={[s.inputInner, { color: T.text }]}
                    placeholder="Security Deposit (optional)"
                    placeholderTextColor={T.textMuted}
                    value={deposit}
                    onChangeText={setDeposit}
                    keyboardType="numeric"
                  />
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>Rent Frequency</Text>
                <View style={s.segmentRow}>
                  {['Monthly', 'Quarterly', 'Yearly'].map(f => (
                    <TouchableOpacity key={f} style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, rentFrequency === f && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setRentFrequency(f)}>
                      <Text style={[s.segmentBtnText, { color: T.textMuted }, rentFrequency === f && s.segmentBtnTextActive]}>{f}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </>
          )}

          {/* LOAN FIELDS */}
          {!isRental && (
            <>
              <Text style={[s.sectionLabel, { color: T.textMuted }]}>LOAN DETAILS</Text>
              <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                <View style={s.inputRow}>
                  <Text style={[s.inputPrefix, { color: T.textMuted }]}>₹</Text>
                  <TextInput
                    style={[s.inputInner, { color: T.text }]}
                    placeholder="Principal Amount *"
                    placeholderTextColor={T.textMuted}
                    value={principal}
                    onChangeText={setPrincipal}
                    keyboardType="numeric"
                  />
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <View style={s.inputRow}>
                  <TextInput
                    style={[s.inputInner, { flex: 1, color: T.text }]}
                    placeholder="Interest Rate *"
                    placeholderTextColor={T.textMuted}
                    value={interestRate}
                    onChangeText={setInterestRate}
                    keyboardType="numeric"
                  />
                  <Text style={[s.inputSuffix, { color: T.textMuted }]}>%</Text>
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>Rate Frequency</Text>
                <View style={s.segmentRow}>
                  {['monthly', 'yearly'].map(f => (
                    <TouchableOpacity key={f} style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, rateFrequency === f && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setRateFrequency(f)}>
                      <Text style={[s.segmentBtnText, { color: T.textMuted }, rateFrequency === f && s.segmentBtnTextActive]}>{f.charAt(0).toUpperCase() + f.slice(1)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>Interest Type</Text>
                <View style={s.segmentRow}>
                  {['simple', 'compound'].map(t => (
                    <TouchableOpacity key={t} style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, interestType === t && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setInterestType(t)}>
                      <Text style={[s.segmentBtnText, { color: T.textMuted }, interestType === t && s.segmentBtnTextActive]}>{t.charAt(0).toUpperCase() + t.slice(1)}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <Text style={[s.sectionLabel, { color: T.textMuted }]}>REPAYMENT</Text>
              <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>Repayment Type</Text>
                <View style={s.segmentRow}>
                  {['Interest Only', 'EMI', 'Bullet'].map(t => (
                    <TouchableOpacity key={t} style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, repaymentType === t && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setRepaymentType(t)}>
                      <Text style={[s.segmentBtnText, { color: T.textMuted }, repaymentType === t && s.segmentBtnTextActive]}>{t}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </>
          )}

          {/* TIMELINE */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>{isRental ? 'LEASE PERIOD' : 'TIMELINE'}</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <Text style={[s.fieldLabel, { color: T.textMuted }]}>{isRental ? 'Lease Start Date' : 'Start Date'}</Text>
            <TouchableOpacity style={s.datePickerBtn} onPress={() => setShowDatePicker(true)}>
              <Text style={[s.datePickerText, { color: T.text }]}>📅 {dateLabel}</Text>
              <Text style={[s.datePickerChevron, { color: T.textMuted }]}>▾</Text>
            </TouchableOpacity>
            <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
            <Text style={[s.fieldLabel, { color: T.textMuted }]}>{isRental ? 'Lease Duration (optional)' : 'Duration (optional)'}</Text>
            <View style={s.durationRow}>
              <TextInput
                style={[s.input, { flex: 1, color: T.text }]}
                placeholder="e.g. 12"
                placeholderTextColor={T.textMuted}
                value={duration}
                onChangeText={setDuration}
                keyboardType="numeric"
              />
              <View style={s.durationUnitRow}>
                {['Days', 'Months', 'Years'].map(u => (
                  <TouchableOpacity key={u} style={[s.durationUnitBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, durationUnit === u && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setDurationUnit(u)}>
                    <Text style={[s.durationUnitText, { color: T.textMuted }, durationUnit === u && s.durationUnitTextActive]}>{u}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>

          <Text style={[s.sectionLabel, { color: T.textMuted }]}>NOTES (OPTIONAL)</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <TextInput
              style={[s.input, s.notesInput, { color: T.text }]}
              placeholder={isRental ? "Property condition, special terms..." : "Any extra notes..."}
              placeholderTextColor={T.textMuted}
              value={notes}
              onChangeText={setNotes}
              multiline
              numberOfLines={3}
            />
          </View>

        </ScrollView>
      </KAVWrapper>

      {/* Date Picker Modal */}
      <Modal visible={showDatePicker} transparent animationType="slide">
        <TouchableOpacity style={s.modalOverlay} activeOpacity={1} onPress={() => setShowDatePicker(false)}>
          <View style={[s.pickerSheet, { backgroundColor: T.cardSolid, borderColor: T.cardBorder }]}>
            <Text style={[s.pickerTitle, { color: T.text }]}>Select Date</Text>
            <View style={s.pickerRow}>
              <ScrollView style={s.pickerCol} showsVerticalScrollIndicator={false}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                  <TouchableOpacity key={d} style={[s.pickerItem, startDay === d && { backgroundColor: T.gold }]} onPress={() => setStartDay(d)}>
                    <Text style={[s.pickerItemText, { color: T.textMuted }, startDay === d && s.pickerItemTextActive]}>{String(d).padStart(2, '0')}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <ScrollView style={s.pickerCol} showsVerticalScrollIndicator={false}>
                {MONTHS.map((m, i) => (
                  <TouchableOpacity key={m} style={[s.pickerItem, startMonth === i && { backgroundColor: T.gold }]} onPress={() => setStartMonth(i)}>
                    <Text style={[s.pickerItemText, { color: T.textMuted }, startMonth === i && s.pickerItemTextActive]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <ScrollView style={s.pickerCol} showsVerticalScrollIndicator={false}>
                {[2022,2023,2024,2025,2026,2027,2028].map(y => (
                  <TouchableOpacity key={y} style={[s.pickerItem, startYear === y && { backgroundColor: T.gold }]} onPress={() => setStartYear(y)}>
                    <Text style={[s.pickerItemText, { color: T.textMuted }, startYear === y && s.pickerItemTextActive]}>{y}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <TouchableOpacity style={[s.pickerDoneBtn, { backgroundColor: T.gold }]} onPress={() => setShowDatePicker(false)}>
              <Text style={s.pickerDoneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Country Picker */}
      <Modal visible={showCountryPicker} transparent animationType="slide">
        <TouchableOpacity style={s.modalOverlay} activeOpacity={1} onPress={() => setShowCountryPicker(false)}>
          <View style={[s.pickerSheet, { backgroundColor: T.cardSolid, borderColor: T.cardBorder }]}>
            <Text style={[s.pickerTitle, { color: T.text }]}>Select Country Code</Text>
            {COUNTRY_CODES.map(c => (
              <TouchableOpacity
                key={c.code}
                style={[s.countryRow, { borderBottomColor: T.divider }, selectedCountry.code === c.code && { backgroundColor: T.gold + '18' }]}
                onPress={() => { setSelectedCountry(c); setPhone(''); setShowCountryPicker(false); }}
              >
                <Text style={s.countryRowFlag}>{c.flag}</Text>
                <Text style={[s.countryRowName, { color: T.text }]}>{c.name}</Text>
                <Text style={[s.countryRowCode, { color: T.textMuted }]}>{c.code}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  scrollView: { flex: 1, backgroundColor: 'transparent' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1 },
  backBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 18 },
  headerTitle: { fontSize: 18, fontWeight: '700' },
  saveBtn: { paddingHorizontal: 20, paddingVertical: 8, borderRadius: 10 },
  saveBtnText: { color: '#000', fontWeight: '800', fontSize: 14 },
  freemiumBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderBottomWidth: 1, paddingHorizontal: 16, paddingVertical: 10 },
  freemiumBannerText: { fontSize: 12, flex: 1 },
  freemiumBannerCta: { fontWeight: '800', fontSize: 13 },
  errorBanner: { backgroundColor: COLORS.redBg, padding: 12, margin: 12, borderRadius: 10, borderWidth: 1, borderColor: COLORS.red },
  errorBannerText: { color: COLORS.red, fontSize: 13 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 60 },
  sectionLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 1, marginTop: 20, marginBottom: 8 },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  typeCard: { flex: 1, borderRadius: 14, padding: 12, alignItems: 'center', borderWidth: 2, gap: 6 },
  typeIcon: { fontSize: 22 },
  typeLabel: { fontSize: 9, fontWeight: '700', textAlign: 'center' },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden', marginBottom: 4 },
  input: { fontSize: 15, paddingHorizontal: 16, paddingVertical: 14 },
  inputDivider: { height: 1 },
  inputRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  inputPrefix: { fontSize: 16, marginRight: 8 },
  inputSuffix: { fontSize: 16, marginLeft: 8 },
  inputInner: { flex: 1, fontSize: 15, paddingVertical: 14 },
  phoneRow: { flexDirection: 'row', alignItems: 'center' },
  countryBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14, gap: 6, borderRightWidth: 1 },
  countryFlag: { fontSize: 20 },
  countryCode: { fontSize: 14, fontWeight: '600' },
  countryChevron: { fontSize: 10 },
  phoneInput: { flex: 1, fontSize: 15, paddingHorizontal: 14, paddingVertical: 14 },
  fieldLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.5, paddingHorizontal: 16, paddingTop: 12, marginBottom: 8 },
  segmentRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, alignItems: 'center', borderWidth: 1 },
  segmentBtnText: { fontSize: 12, fontWeight: '600' },
  segmentBtnTextActive: { color: '#000' },
  datePickerBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  datePickerText: { fontSize: 15 },
  datePickerChevron: { fontSize: 12 },
  durationRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  durationUnitRow: { flexDirection: 'row', gap: 6 },
  durationUnitBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, borderWidth: 1 },
  durationUnitText: { fontSize: 12, fontWeight: '600' },
  durationUnitTextActive: { color: '#000' },
  notesInput: { paddingTop: 14, minHeight: 80, textAlignVertical: 'top' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  pickerSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, borderWidth: 1 },
  pickerTitle: { fontSize: 16, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  pickerRow: { flexDirection: 'row', height: 200, gap: 8 },
  pickerCol: { flex: 1 },
  pickerItem: { paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  pickerItemText: { fontSize: 14 },
  pickerItemTextActive: { color: '#000', fontWeight: '700' },
  pickerDoneBtn: { borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
  pickerDoneBtnText: { color: '#000', fontWeight: '800', fontSize: 15 },
  countryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  countryRowFlag: { fontSize: 24 },
  countryRowName: { flex: 1, fontSize: 15 },
  countryRowCode: { fontSize: 14 },
});
