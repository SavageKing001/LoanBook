import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  SafeAreaView, TextInput, Modal, ActivityIndicator
} from 'react-native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { useFreemium, FREE_LOAN_LIMIT } from '../hooks/useFreemium';
import { getCurrentUser } from '../hooks/useCurrentUser';
import UpgradeModal from '../components/UpgradeModal';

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

export default function AddLoanScreen({ navigation }: any) {
  const { canAddLoan, loansRemaining, isPro, upgradeToPro, refresh } = useFreemium();
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [gateChecked, setGateChecked] = useState(false);

  const [loanType, setLoanType] = useState<'loan' | 'rental' | 'business'>('loan');

  // Common fields
  const [borrowerName, setBorrowerName] = useState('');
  const [selectedCountry, setSelectedCountry] = useState(COUNTRY_CODES[0]);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Loan / Business fields
  const [principal, setPrincipal] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [interestType, setInterestType] = useState('simple');
  const [rateFrequency, setRateFrequency] = useState('monthly');
  const [repaymentType, setRepaymentType] = useState('Interest Only');
  const [duration, setDuration] = useState('');
  const [durationUnit, setDurationUnit] = useState('Months');

  // Rental fields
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

      const { error: err } = await supabase.from('loans').insert([insertData]);
      if (err) throw err;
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
    <SafeAreaView style={styles.safe}>
      <UpgradeModal visible={showUpgrade} onClose={handleUpgradeClose} onUpgrade={handleUpgrade} reason="limit" />

      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backArrow}>←</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>New Entry</Text>
        <TouchableOpacity style={styles.saveBtn} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator size="small" color="#000" /> : <Text style={styles.saveBtnText}>Save</Text>}
        </TouchableOpacity>
      </View>

      {!isPro && canAddLoan && (
        <TouchableOpacity style={styles.freemiumBanner} onPress={() => setShowUpgrade(true)}>
          <Text style={styles.freemiumBannerText}>
            {loansRemaining === 1 ? '⚠️ Last free slot!' : `📊 ${loansRemaining} of ${FREE_LOAN_LIMIT} free slots remaining`}
          </Text>
          <Text style={styles.freemiumBannerCta}>Upgrade ›</Text>
        </TouchableOpacity>
      )}

      {error ? (
        <TouchableOpacity style={styles.errorBanner} onPress={() => setError('')}>
          <Text style={styles.errorBannerText}>⚠️ {error} (tap to dismiss)</Text>
        </TouchableOpacity>
      ) : null}

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        {/* TYPE SELECTOR */}
        <Text style={styles.sectionLabel}>TYPE</Text>
        <View style={styles.typeRow}>
          {LOAN_TYPES.map(t => (
            <TouchableOpacity
              key={t.key}
              style={[styles.typeCard, loanType === t.key && styles.typeCardActive]}
              onPress={() => setLoanType(t.key as any)}
            >
              <Text style={styles.typeIcon}>{t.icon}</Text>
              <Text style={[styles.typeLabel, loanType === t.key && styles.typeLabelActive]}>{t.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* BORROWER / TENANT INFO */}
        <Text style={styles.sectionLabel}>{isRental ? 'TENANT INFO' : 'BORROWER INFO'}</Text>
        <View style={styles.card}>
          <TextInput
            style={styles.input}
            placeholder={isRental ? 'Tenant Full Name *' : 'Full Name *'}
            placeholderTextColor={COLORS.muted}
            value={borrowerName}
            onChangeText={setBorrowerName}
          />
          <View style={styles.inputDivider} />
          <View style={styles.phoneRow}>
            <TouchableOpacity style={styles.countryBtn} onPress={() => setShowCountryPicker(true)}>
              <Text style={styles.countryFlag}>{selectedCountry.flag}</Text>
              <Text style={styles.countryCode}>{selectedCountry.code}</Text>
              <Text style={styles.countryChevron}>▾</Text>
            </TouchableOpacity>
            <TextInput
              style={styles.phoneInput}
              placeholder="Phone number"
              placeholderTextColor={COLORS.muted}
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
            <Text style={styles.sectionLabel}>PROPERTY DETAILS</Text>
            <View style={styles.card}>
              <TextInput
                style={styles.input}
                placeholder="Property Address (optional)"
                placeholderTextColor={COLORS.muted}
                value={propertyAddress}
                onChangeText={setPropertyAddress}
              />
              <View style={styles.inputDivider} />
              <View style={styles.inputRow}>
                <Text style={styles.inputPrefix}>₹</Text>
                <TextInput
                  style={styles.inputInner}
                  placeholder="Monthly Rent *"
                  placeholderTextColor={COLORS.muted}
                  value={monthlyRent}
                  onChangeText={setMonthlyRent}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.inputDivider} />
              <View style={styles.inputRow}>
                <Text style={styles.inputPrefix}>₹</Text>
                <TextInput
                  style={styles.inputInner}
                  placeholder="Security Deposit (optional)"
                  placeholderTextColor={COLORS.muted}
                  value={deposit}
                  onChangeText={setDeposit}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.inputDivider} />
              <Text style={styles.fieldLabel}>Rent Frequency</Text>
              <View style={styles.segmentRow}>
                {['Monthly', 'Quarterly', 'Yearly'].map(f => (
                  <TouchableOpacity key={f} style={[styles.segmentBtn, rentFrequency === f && styles.segmentBtnActive]} onPress={() => setRentFrequency(f)}>
                    <Text style={[styles.segmentBtnText, rentFrequency === f && styles.segmentBtnTextActive]}>{f}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
        )}

        {/* LOAN FIELDS */}
        {!isRental && (
          <>
            <Text style={styles.sectionLabel}>LOAN DETAILS</Text>
            <View style={styles.card}>
              <View style={styles.inputRow}>
                <Text style={styles.inputPrefix}>₹</Text>
                <TextInput
                  style={styles.inputInner}
                  placeholder="Principal Amount *"
                  placeholderTextColor={COLORS.muted}
                  value={principal}
                  onChangeText={setPrincipal}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.inputDivider} />
              <View style={styles.inputRow}>
                <TextInput
                  style={[styles.inputInner, { flex: 1 }]}
                  placeholder="Interest Rate *"
                  placeholderTextColor={COLORS.muted}
                  value={interestRate}
                  onChangeText={setInterestRate}
                  keyboardType="numeric"
                />
                <Text style={styles.inputSuffix}>%</Text>
              </View>
              <View style={styles.inputDivider} />
              <Text style={styles.fieldLabel}>Rate Frequency</Text>
              <View style={styles.segmentRow}>
                {['monthly', 'yearly'].map(f => (
                  <TouchableOpacity key={f} style={[styles.segmentBtn, rateFrequency === f && styles.segmentBtnActive]} onPress={() => setRateFrequency(f)}>
                    <Text style={[styles.segmentBtnText, rateFrequency === f && styles.segmentBtnTextActive]}>{f.charAt(0).toUpperCase() + f.slice(1)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.inputDivider} />
              <Text style={styles.fieldLabel}>Interest Type</Text>
              <View style={styles.segmentRow}>
                {['simple', 'compound'].map(t => (
                  <TouchableOpacity key={t} style={[styles.segmentBtn, interestType === t && styles.segmentBtnActive]} onPress={() => setInterestType(t)}>
                    <Text style={[styles.segmentBtnText, interestType === t && styles.segmentBtnTextActive]}>{t.charAt(0).toUpperCase() + t.slice(1)}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            <Text style={styles.sectionLabel}>REPAYMENT</Text>
            <View style={styles.card}>
              <Text style={styles.fieldLabel}>Repayment Type</Text>
              <View style={styles.segmentRow}>
                {['Interest Only', 'EMI', 'Bullet'].map(t => (
                  <TouchableOpacity key={t} style={[styles.segmentBtn, repaymentType === t && styles.segmentBtnActive]} onPress={() => setRepaymentType(t)}>
                    <Text style={[styles.segmentBtnText, repaymentType === t && styles.segmentBtnTextActive]}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </>
        )}

        {/* TIMELINE */}
        <Text style={styles.sectionLabel}>{isRental ? 'LEASE PERIOD' : 'TIMELINE'}</Text>
        <View style={styles.card}>
          <Text style={styles.fieldLabel}>{isRental ? 'Lease Start Date' : 'Start Date'}</Text>
          <TouchableOpacity style={styles.datePickerBtn} onPress={() => setShowDatePicker(true)}>
            <Text style={styles.datePickerText}>📅 {dateLabel}</Text>
            <Text style={styles.datePickerChevron}>▾</Text>
          </TouchableOpacity>
          <View style={styles.inputDivider} />
          <Text style={styles.fieldLabel}>{isRental ? 'Lease Duration (optional)' : 'Duration (optional)'}</Text>
          <View style={styles.durationRow}>
            <TextInput
              style={[styles.input, { flex: 1 }]}
              placeholder="e.g. 12"
              placeholderTextColor={COLORS.muted}
              value={duration}
              onChangeText={setDuration}
              keyboardType="numeric"
            />
            <View style={styles.durationUnitRow}>
              {['Days', 'Months', 'Years'].map(u => (
                <TouchableOpacity key={u} style={[styles.durationUnitBtn, durationUnit === u && styles.durationUnitBtnActive]} onPress={() => setDurationUnit(u)}>
                  <Text style={[styles.durationUnitText, durationUnit === u && styles.durationUnitTextActive]}>{u}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>

        <Text style={styles.sectionLabel}>NOTES (OPTIONAL)</Text>
        <View style={styles.card}>
          <TextInput
            style={[styles.input, styles.notesInput]}
            placeholder={isRental ? "Property condition, special terms..." : "Any extra notes..."}
            placeholderTextColor={COLORS.muted}
            value={notes}
            onChangeText={setNotes}
            multiline
            numberOfLines={3}
          />
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Date Picker Modal */}
      <Modal visible={showDatePicker} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowDatePicker(false)}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Select Date</Text>
            <View style={styles.pickerRow}>
              <ScrollView style={styles.pickerCol} showsVerticalScrollIndicator={false}>
                {Array.from({ length: 31 }, (_, i) => i + 1).map(d => (
                  <TouchableOpacity key={d} style={[styles.pickerItem, startDay === d && styles.pickerItemActive]} onPress={() => setStartDay(d)}>
                    <Text style={[styles.pickerItemText, startDay === d && styles.pickerItemTextActive]}>{String(d).padStart(2, '0')}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <ScrollView style={styles.pickerCol} showsVerticalScrollIndicator={false}>
                {MONTHS.map((m, i) => (
                  <TouchableOpacity key={m} style={[styles.pickerItem, startMonth === i && styles.pickerItemActive]} onPress={() => setStartMonth(i)}>
                    <Text style={[styles.pickerItemText, startMonth === i && styles.pickerItemTextActive]}>{m}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
              <ScrollView style={styles.pickerCol} showsVerticalScrollIndicator={false}>
                {[2022,2023,2024,2025,2026,2027,2028].map(y => (
                  <TouchableOpacity key={y} style={[styles.pickerItem, startYear === y && styles.pickerItemActive]} onPress={() => setStartYear(y)}>
                    <Text style={[styles.pickerItemText, startYear === y && styles.pickerItemTextActive]}>{y}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            </View>
            <TouchableOpacity style={styles.pickerDoneBtn} onPress={() => setShowDatePicker(false)}>
              <Text style={styles.pickerDoneBtnText}>Done</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Country Picker */}
      <Modal visible={showCountryPicker} transparent animationType="slide">
        <TouchableOpacity style={styles.modalOverlay} activeOpacity={1} onPress={() => setShowCountryPicker(false)}>
          <View style={styles.pickerSheet}>
            <Text style={styles.pickerTitle}>Select Country Code</Text>
            {COUNTRY_CODES.map(c => (
              <TouchableOpacity
                key={c.code}
                style={[styles.countryRow, selectedCountry.code === c.code && styles.countryRowActive]}
                onPress={() => { setSelectedCountry(c); setPhone(''); setShowCountryPicker(false); }}
              >
                <Text style={styles.countryRowFlag}>{c.flag}</Text>
                <Text style={styles.countryRowName}>{c.name}</Text>
                <Text style={styles.countryRowCode}>{c.code}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.card, alignItems: 'center', justifyContent: 'center' },
  backArrow: { color: COLORS.white, fontSize: 18 },
  headerTitle: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  saveBtn: { backgroundColor: COLORS.gold, paddingHorizontal: 20, paddingVertical: 8, borderRadius: 10 },
  saveBtnText: { color: '#000', fontWeight: '800', fontSize: 14 },
  freemiumBanner: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#1A1200', borderBottomWidth: 1, borderBottomColor: COLORS.gold + '40', paddingHorizontal: 16, paddingVertical: 10 },
  freemiumBannerText: { color: COLORS.gold, fontSize: 12, flex: 1 },
  freemiumBannerCta: { color: COLORS.gold, fontWeight: '800', fontSize: 13 },
  errorBanner: { backgroundColor: COLORS.redBg, padding: 12, margin: 12, borderRadius: 10, borderWidth: 1, borderColor: COLORS.red },
  errorBannerText: { color: COLORS.red, fontSize: 13 },
  container: { flex: 1, paddingHorizontal: 16 },
  sectionLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '600', letterSpacing: 1, marginTop: 20, marginBottom: 8 },
  typeRow: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  typeCard: { flex: 1, backgroundColor: COLORS.card, borderRadius: 14, padding: 12, alignItems: 'center', borderWidth: 2, borderColor: COLORS.cardBorder, gap: 6 },
  typeCardActive: { borderColor: COLORS.gold, backgroundColor: '#1A1200' },
  typeIcon: { fontSize: 22 },
  typeLabel: { color: COLORS.muted, fontSize: 9, fontWeight: '700', textAlign: 'center' },
  typeLabelActive: { color: COLORS.gold },
  card: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.cardBorder, overflow: 'hidden', marginBottom: 4 },
  input: { color: COLORS.white, fontSize: 15, paddingHorizontal: 16, paddingVertical: 14 },
  inputDivider: { height: 1, backgroundColor: COLORS.cardBorder },
  inputRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16 },
  inputPrefix: { color: COLORS.muted, fontSize: 16, marginRight: 8 },
  inputSuffix: { color: COLORS.muted, fontSize: 16, marginLeft: 8 },
  inputInner: { flex: 1, color: COLORS.white, fontSize: 15, paddingVertical: 14 },
  phoneRow: { flexDirection: 'row', alignItems: 'center' },
  countryBtn: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 14, gap: 6, borderRightWidth: 1, borderRightColor: COLORS.cardBorder },
  countryFlag: { fontSize: 20 },
  countryCode: { color: COLORS.white, fontSize: 14, fontWeight: '600' },
  countryChevron: { color: COLORS.muted, fontSize: 10 },
  phoneInput: { flex: 1, color: COLORS.white, fontSize: 15, paddingHorizontal: 14, paddingVertical: 14 },
  fieldLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '600', letterSpacing: 0.5, paddingHorizontal: 16, paddingTop: 12, marginBottom: 8 },
  segmentRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 12 },
  segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 8, backgroundColor: '#0D0D0D', alignItems: 'center', borderWidth: 1, borderColor: COLORS.cardBorder },
  segmentBtnActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  segmentBtnText: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  segmentBtnTextActive: { color: '#000' },
  datePickerBtn: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14 },
  datePickerText: { color: COLORS.white, fontSize: 15 },
  datePickerChevron: { color: COLORS.muted, fontSize: 12 },
  durationRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingBottom: 12 },
  durationUnitRow: { flexDirection: 'row', gap: 6 },
  durationUnitBtn: { paddingHorizontal: 10, paddingVertical: 8, borderRadius: 8, backgroundColor: '#0D0D0D', borderWidth: 1, borderColor: COLORS.cardBorder },
  durationUnitBtnActive: { backgroundColor: COLORS.gold, borderColor: COLORS.gold },
  durationUnitText: { color: COLORS.muted, fontSize: 12, fontWeight: '600' },
  durationUnitTextActive: { color: '#000' },
  notesInput: { paddingTop: 14, minHeight: 80, textAlignVertical: 'top' },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  pickerSheet: { backgroundColor: COLORS.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, borderWidth: 1, borderColor: COLORS.cardBorder },
  pickerTitle: { color: COLORS.white, fontSize: 16, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  pickerRow: { flexDirection: 'row', height: 200, gap: 8 },
  pickerCol: { flex: 1 },
  pickerItem: { paddingVertical: 10, alignItems: 'center', borderRadius: 8 },
  pickerItemActive: { backgroundColor: COLORS.gold },
  pickerItemText: { color: COLORS.muted, fontSize: 14 },
  pickerItemTextActive: { color: '#000', fontWeight: '700' },
  pickerDoneBtn: { backgroundColor: COLORS.gold, borderRadius: 12, paddingVertical: 14, alignItems: 'center', marginTop: 16 },
  pickerDoneBtnText: { color: '#000', fontWeight: '800', fontSize: 15 },
  countryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: COLORS.cardBorder },
  countryRowActive: { backgroundColor: '#1A1200' },
  countryRowFlag: { fontSize: 24 },
  countryRowName: { flex: 1, color: COLORS.white, fontSize: 15 },
  countryRowCode: { color: COLORS.muted, fontSize: 14 },
});