import React, { useState, useEffect } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  TextInput, Modal, ActivityIndicator, KeyboardAvoidingView, Platform, Dimensions
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { saveSchedule } from '../utils/scheduleUtils';
import { useFreemium, FREE_LOAN_LIMIT } from '../hooks/useFreemium';
import { getCurrentUser } from '../hooks/useCurrentUser';
import UpgradeModal from '../components/UpgradeModal';
import { GradientBackground } from '../components/TabScreenWrapper';
import { useTheme } from '../contexts/ThemeContext';
import { CURRENCIES, getCurrencySymbol } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';

const COUNTRY_CODES = [
  { code: '+91', flag: '🇮🇳', name: 'India', maxLen: 10 },
  { code: '+1', flag: '🇺🇸', name: 'USA', maxLen: 10 },
  { code: '+65', flag: '🇸🇬', name: 'Singapore', maxLen: 8 },
  { code: '+971', flag: '🇦🇪', name: 'UAE', maxLen: 9 },
  { code: '+44', flag: '🇬🇧', name: 'UK', maxLen: 10 },
  { code: '+60', flag: '🇲🇾', name: 'Malaysia', maxLen: 10 },
];

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

const LOAN_TYPE_ICONS: Record<string, string> = { loan: '💵', rental: '🏠', business: '💼' };
const LOAN_TYPE_KEYS = ['loan', 'rental', 'business'] as const;
function getLoanTypeLabel(key: string) {
  if (key === 'loan') return t('loan.personal');
  if (key === 'rental') return t('loan.rental');
  return t('loan.business');
}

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

  // Late fee
  const [lateFeeEnabled, setLateFeeEnabled] = useState(false);
  const [lateFeeType, setLateFeeType] = useState<'flat' | 'percentage'>('flat');
  const [lateFeeValue, setLateFeeValue] = useState('');

  // Blacklist check
  const [blacklistWarning, setBlacklistWarning] = useState(false);
  const [blacklistReason, setBlacklistReason] = useState('');
  const [blacklistedBorrowerName, setBlacklistedBorrowerName] = useState('');
  const [proceedAnyway, setProceedAnyway] = useState(false);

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
  const [currency, setCurrency] = useState('INR');
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);

  useEffect(() => { refresh().then(() => setGateChecked(true)); }, []);
  useEffect(() => { if (gateChecked && !canAddLoan) setShowUpgrade(true); }, [gateChecked, canAddLoan]);
  useEffect(() => {
    AsyncStorage.getItem('default_currency').then(v => { if (v) setCurrency(v); });
  }, []);

  const handleUpgrade = async () => { await upgradeToPro(); setShowUpgrade(false); };
  const handleUpgradeClose = () => { setShowUpgrade(false); if (!canAddLoan) navigation.goBack(); };

  // Check if the entered phone belongs to a blacklisted borrower
  const checkBlacklist = async () => {
    if (!phone.trim() || proceedAnyway) return;
    const fullPhone = `${selectedCountry.code}${phone.trim()}`;
    try {
      const { data } = await supabase
        .from('borrowers')
        .select('name, is_blacklisted, blacklist_reason')
        .eq('phone', fullPhone)
        .eq('is_blacklisted', true)
        .maybeSingle();
      if (data) {
        setBlacklistedBorrowerName(data.name || 'This borrower');
        setBlacklistReason(data.blacklist_reason || 'No reason provided');
        setBlacklistWarning(true);
      }
    } catch { /* silent */ }
  };

  const handleSave = async () => {
    if (!canAddLoan) { setShowUpgrade(true); return; }
    if (!borrowerName.trim()) { setError(loanType === 'rental' ? t('loan.err_tenant') : t('loan.err_borrower')); return; }
    if (loanType === 'rental') {
      if (!monthlyRent || isNaN(Number(monthlyRent))) { setError(t('loan.err_rent')); return; }
    } else {
      if (!principal || isNaN(Number(principal))) { setError(t('loan.err_principal')); return; }
      if (!interestRate || isNaN(Number(interestRate))) { setError(t('loan.err_rate')); return; }
    }

    setSaving(true);
    setError('');
    try {
      const user = await getCurrentUser();
      if (!user) { setError(t('loan.err_login')); return; }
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
        currency,
        late_fee_type: lateFeeEnabled ? lateFeeType : 'none',
        late_fee_value: lateFeeEnabled ? (parseFloat(lateFeeValue) || 0) : 0,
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

      {/* Blacklist Warning Modal */}
      <Modal visible={blacklistWarning} transparent animationType="fade">
        <View style={s.blacklistModalOverlay}>
          <View style={s.blacklistModalBox}>
            <Text style={s.blacklistModalIcon}>🚫</Text>
            <Text style={s.blacklistModalTitle}>Blacklisted Borrower</Text>
            <Text style={s.blacklistModalName}>{blacklistedBorrowerName}</Text>
            <View style={s.blacklistReasonBox}>
              <Text style={s.blacklistReasonLabel}>Reason</Text>
              <Text style={s.blacklistReasonText}>{blacklistReason}</Text>
            </View>
            <Text style={s.blacklistModalWarning}>
              This borrower has been blacklisted. Are you sure you want to add a loan for them?
            </Text>
            <View style={s.blacklistModalBtns}>
              <TouchableOpacity
                style={s.blacklistCancelBtn}
                onPress={() => { setBlacklistWarning(false); setPhone(''); }}
              >
                <Text style={s.blacklistCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={s.blacklistProceedBtn}
                onPress={() => { setProceedAnyway(true); setBlacklistWarning(false); }}
              >
                <Text style={s.blacklistProceedText}>Add Anyway</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Header */}
      <View style={[s.header, { borderBottomColor: T.cardBorder }]}>
        <TouchableOpacity style={[s.backBtn, { backgroundColor: T.card, borderColor: T.cardBorder }]} onPress={() => navigation.goBack()}>
          <Text style={[s.backArrow, { color: T.text }]}>←</Text>
        </TouchableOpacity>
        <Text style={[s.headerTitle, { color: T.text }]}>{t('loan.new_entry')}</Text>
        <TouchableOpacity style={[s.saveBtn, { backgroundColor: T.gold }]} onPress={handleSave} disabled={saving}>
          {saving ? <ActivityIndicator size="small" color="#000" /> : <Text style={s.saveBtnText}>{t('common.save')}</Text>}
        </TouchableOpacity>
      </View>

      {!isPro && canAddLoan && (
        <TouchableOpacity style={[s.freemiumBanner, { backgroundColor: T.gold + '18', borderBottomColor: T.gold + '40' }]} onPress={() => setShowUpgrade(true)}>
          <Text style={[s.freemiumBannerText, { color: T.gold }]}>
            {loansRemaining === 1 ? t('loan.last_free_slot') : t('loan.free_slots', { remaining: loansRemaining, total: FREE_LOAN_LIMIT })}
          </Text>
          <Text style={[s.freemiumBannerCta, { color: T.gold }]}>{t('common.upgrade')}</Text>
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
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>{t('loan.type')}</Text>
          <View style={s.typeRow}>
            {LOAN_TYPE_KEYS.map(key => (
              <TouchableOpacity
                key={key}
                style={[s.typeCard, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }, loanType === key && { borderColor: T.gold, backgroundColor: T.gold + '18' }]}
                onPress={() => setLoanType(key as any)}
              >
                <Text style={s.typeIcon}>{LOAN_TYPE_ICONS[key]}</Text>
                <Text style={[s.typeLabel, { color: T.textMuted }, loanType === key && { color: T.gold }]}>{getLoanTypeLabel(key)}</Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* CURRENCY */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>{t('loan.currency')}</Text>
          <TouchableOpacity
            style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}
            onPress={() => setShowCurrencyPicker(true)}
            activeOpacity={0.75}
          >
            <View style={s.datePickerBtn}>
              <Text style={[s.datePickerText, { color: T.text }]}>
                {getCurrencySymbol(currency)}  {CURRENCIES.find(c => c.code === currency)?.name || currency}
              </Text>
              <Text style={[s.datePickerChevron, { color: T.textMuted }]}>▾</Text>
            </View>
          </TouchableOpacity>

          {/* BORROWER / TENANT INFO */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>{isRental ? t('loan.tenant_info') : t('loan.borrower_info')}</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <TextInput
              style={[s.input, { color: T.text }]}
              placeholder={isRental ? t('loan.tenant_name') : t('loan.full_name')}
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
                placeholder={t('loan.phone')}
                placeholderTextColor={T.textMuted}
                value={phone}
                onChangeText={v => { setPhone(v); setProceedAnyway(false); }}
                onBlur={checkBlacklist}
                keyboardType="phone-pad"
                maxLength={selectedCountry.maxLen}
              />
            </View>
          </View>

          {/* RENTAL FIELDS */}
          {isRental && (
            <>
              <Text style={[s.sectionLabel, { color: T.textMuted }]}>{t('loan.property_details')}</Text>
              <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                <TextInput
                  style={[s.input, { color: T.text }]}
                  placeholder={t('loan.property_address')}
                  placeholderTextColor={T.textMuted}
                  value={propertyAddress}
                  onChangeText={setPropertyAddress}
                />
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <View style={s.inputRow}>
                  <Text style={[s.inputPrefix, { color: T.textMuted }]}>{getCurrencySymbol(currency)}</Text>
                  <TextInput
                    style={[s.inputInner, { color: T.text }]}
                    placeholder={t('loan.monthly_rent')}
                    placeholderTextColor={T.textMuted}
                    value={monthlyRent}
                    onChangeText={setMonthlyRent}
                    keyboardType="numeric"
                  />
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <View style={s.inputRow}>
                  <Text style={[s.inputPrefix, { color: T.textMuted }]}>{getCurrencySymbol(currency)}</Text>
                  <TextInput
                    style={[s.inputInner, { color: T.text }]}
                    placeholder={t('loan.security_deposit')}
                    placeholderTextColor={T.textMuted}
                    value={deposit}
                    onChangeText={setDeposit}
                    keyboardType="numeric"
                  />
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>{t('loan.rent_frequency')}</Text>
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
              <Text style={[s.sectionLabel, { color: T.textMuted }]}>{t('loan.loan_details')}</Text>
              <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                <View style={s.inputRow}>
                  <Text style={[s.inputPrefix, { color: T.textMuted }]}>{getCurrencySymbol(currency)}</Text>
                  <TextInput
                    style={[s.inputInner, { color: T.text }]}
                    placeholder={t('loan.principal')}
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
                    placeholder={t('loan.interest_rate')}
                    placeholderTextColor={T.textMuted}
                    value={interestRate}
                    onChangeText={setInterestRate}
                    keyboardType="numeric"
                  />
                  <Text style={[s.inputSuffix, { color: T.textMuted }]}>%</Text>
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>{t('loan.rate_frequency')}</Text>
                <View style={s.segmentRow}>
                  {(['monthly', 'yearly'] as const).map(f => (
                    <TouchableOpacity key={f} style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, rateFrequency === f && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setRateFrequency(f)}>
                      <Text style={[s.segmentBtnText, { color: T.textMuted }, rateFrequency === f && s.segmentBtnTextActive]}>{f === 'monthly' ? t('common.monthly') : t('common.yearly')}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>{t('loan.interest_type')}</Text>
                <View style={s.segmentRow}>
                  {(['simple', 'compound'] as const).map(v => (
                    <TouchableOpacity key={v} style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, interestType === v && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setInterestType(v)}>
                      <Text style={[s.segmentBtnText, { color: T.textMuted }, interestType === v && s.segmentBtnTextActive]}>{v === 'simple' ? t('common.simple') : t('common.compound')}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>

              <Text style={[s.sectionLabel, { color: T.textMuted }]}>{t('loan.repayment')}</Text>
              <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                <Text style={[s.fieldLabel, { color: T.textMuted }]}>{t('loan.repayment_type')}</Text>
                <View style={s.segmentRow}>
                  {(['Interest Only', 'EMI', 'Bullet'] as const).map(v => (
                    <TouchableOpacity key={v} style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, repaymentType === v && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setRepaymentType(v)}>
                      <Text style={[s.segmentBtnText, { color: T.textMuted }, repaymentType === v && s.segmentBtnTextActive]}>{v === 'Interest Only' ? t('loan.interest_only') : v === 'EMI' ? t('loan.emi') : t('loan.bullet')}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
            </>
          )}

          {/* TIMELINE */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>{isRental ? t('loan.lease_period') : t('loan.timeline')}</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <Text style={[s.fieldLabel, { color: T.textMuted }]}>{isRental ? t('loan.lease_start_date') : t('loan.start_date')}</Text>
            <TouchableOpacity style={s.datePickerBtn} onPress={() => setShowDatePicker(true)}>
              <Text style={[s.datePickerText, { color: T.text }]}>📅 {dateLabel}</Text>
              <Text style={[s.datePickerChevron, { color: T.textMuted }]}>▾</Text>
            </TouchableOpacity>
            <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
            <Text style={[s.fieldLabel, { color: T.textMuted }]}>{isRental ? t('loan.lease_duration') : t('loan.duration')}</Text>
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
                {(['Days', 'Months', 'Years'] as const).map(u => (
                  <TouchableOpacity key={u} style={[s.durationUnitBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, durationUnit === u && { backgroundColor: T.gold, borderColor: T.gold }]} onPress={() => setDurationUnit(u)}>
                    <Text style={[s.durationUnitText, { color: T.textMuted }, durationUnit === u && s.durationUnitTextActive]}>{u === 'Days' ? t('common.days') : u === 'Months' ? t('common.months') : t('common.years')}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>
          </View>

          {/* LATE FEE */}
          {!isRental && (
            <>
              <Text style={[s.sectionLabel, { color: T.textMuted }]}>LATE FEE</Text>
              <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                {/* Toggle row */}
                <View style={s.lateFeeToggleRow}>
                  <Text style={[s.lateFeeToggleLabel, { color: T.text }]}>Charge late fee on overdue payments</Text>
                  <TouchableOpacity
                    style={[s.lateFeeToggle, lateFeeEnabled && s.lateFeeToggleOn]}
                    onPress={() => setLateFeeEnabled(v => !v)}
                    activeOpacity={0.7}
                  >
                    <View style={[s.lateFeeThumb, lateFeeEnabled && s.lateFeeThumbOn]} />
                  </TouchableOpacity>
                </View>

                {lateFeeEnabled && (
                  <>
                    <View style={[s.inputDivider, { backgroundColor: T.divider }]} />
                    {/* Type selector */}
                    <Text style={[s.fieldLabel, { color: T.textMuted }]}>FEE TYPE</Text>
                    <View style={[s.segmentRow, { paddingBottom: 0 }]}>
                      {(['flat', 'percentage'] as const).map(opt => (
                        <TouchableOpacity
                          key={opt}
                          style={[s.segmentBtn, { backgroundColor: T.inputBg, borderColor: T.cardBorder }, lateFeeType === opt && { backgroundColor: T.gold, borderColor: T.gold }]}
                          onPress={() => setLateFeeType(opt)}
                        >
                          <Text style={[s.segmentBtnText, { color: T.textMuted }, lateFeeType === opt && s.segmentBtnTextActive]}>
                            {opt === 'flat' ? 'Flat per day' : '% per day'}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <View style={[s.inputDivider, { backgroundColor: T.divider, marginTop: 12 }]} />
                    {/* Amount input */}
                    <View style={s.inputRow}>
                      <Text style={[s.inputPrefix, { color: T.textMuted }]}>
                        {lateFeeType === 'flat' ? getCurrencySymbol(currency) : '%'}
                      </Text>
                      <TextInput
                        style={[s.inputInner, { color: T.text }]}
                        placeholder={lateFeeType === 'flat' ? 'e.g. 50' : 'e.g. 1.5'}
                        placeholderTextColor={T.textMuted}
                        value={lateFeeValue}
                        onChangeText={setLateFeeValue}
                        keyboardType="numeric"
                      />
                      <Text style={[s.inputSuffix, { color: T.textMuted }]}>
                        {lateFeeType === 'flat' ? '/ day' : '% / day'}
                      </Text>
                    </View>
                  </>
                )}
              </View>
            </>
          )}

          <Text style={[s.sectionLabel, { color: T.textMuted }]}>{t('loan.notes_section')}</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <TextInput
              style={[s.input, s.notesInput, { color: T.text }]}
              placeholder={isRental ? t('loan.property_notes') : t('loan.notes_placeholder')}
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
            <Text style={[s.pickerTitle, { color: T.text }]}>{t('loan.select_date')}</Text>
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
              <Text style={s.pickerDoneBtnText}>{t('common.done')}</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Country Picker */}
      <Modal visible={showCountryPicker} transparent animationType="slide">
        <TouchableOpacity style={s.modalOverlay} activeOpacity={1} onPress={() => setShowCountryPicker(false)}>
          <View style={[s.pickerSheet, { backgroundColor: T.cardSolid, borderColor: T.cardBorder }]}>
            <Text style={[s.pickerTitle, { color: T.text }]}>{t('loan.select_country')}</Text>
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

      {/* Currency Picker */}
      <Modal visible={showCurrencyPicker} transparent animationType="slide">
        <TouchableOpacity style={s.modalOverlay} activeOpacity={1} onPress={() => setShowCurrencyPicker(false)}>
          <View style={[s.pickerSheet, { backgroundColor: T.cardSolid, borderColor: T.cardBorder }]}>
            <Text style={[s.pickerTitle, { color: T.text }]}>{t('loan.select_currency')}</Text>
            {CURRENCIES.map(cur => (
              <TouchableOpacity
                key={cur.code}
                style={[s.currencyRow, { borderBottomColor: T.divider }, currency === cur.code && { backgroundColor: T.gold + '18' }]}
                onPress={() => { setCurrency(cur.code); setShowCurrencyPicker(false); }}
              >
                <Text style={[s.currencySymbol, { color: currency === cur.code ? T.gold : T.text }]}>{cur.symbol}</Text>
                <Text style={[s.currencyCode, { color: T.text }]}>{cur.code}</Text>
                <Text style={[s.currencyName, { color: T.textMuted }]}>{cur.name}</Text>
                {currency === cur.code && <Text style={[s.currencyCheck, { color: T.gold }]}>✓</Text>}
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
  // Late fee toggle
  lateFeeToggleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 14 },
  lateFeeToggleLabel: { fontSize: 14, fontWeight: '600', flex: 1, marginRight: 12 },
  lateFeeToggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: '#333', justifyContent: 'center', paddingHorizontal: 2 },
  lateFeeToggleOn: { backgroundColor: '#D4A843' },
  lateFeeThumb: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#888', alignSelf: 'flex-start' },
  lateFeeThumbOn: { backgroundColor: '#000', alignSelf: 'flex-end' },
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
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, borderBottomWidth: 1 },
  currencySymbol: { fontSize: 18, fontWeight: '700', width: 30, textAlign: 'center' },
  currencyCode: { fontSize: 14, fontWeight: '700', width: 40 },
  currencyName: { flex: 1, fontSize: 14 },
  currencyCheck: { fontSize: 16, fontWeight: '800' },

  // Blacklist warning modal
  blacklistModalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  blacklistModalBox: { backgroundColor: '#0D0D0D', borderRadius: 24, padding: 28, width: '100%', borderWidth: 1, borderColor: '#2A2A2A', alignItems: 'center' },
  blacklistModalIcon: { fontSize: 40, marginBottom: 10 },
  blacklistModalTitle: { fontSize: 20, fontWeight: '800', color: COLORS.red, marginBottom: 4, textAlign: 'center' },
  blacklistModalName: { fontSize: 16, fontWeight: '700', color: COLORS.white, marginBottom: 16 },
  blacklistReasonBox: { width: '100%', backgroundColor: '#1A1A1A', borderRadius: 12, padding: 14, marginBottom: 14, borderWidth: 1, borderColor: '#2A2A2A' },
  blacklistReasonLabel: { fontSize: 10, fontWeight: '600', color: COLORS.muted, letterSpacing: 0.5, marginBottom: 4 },
  blacklistReasonText: { fontSize: 14, color: COLORS.red, lineHeight: 20 },
  blacklistModalWarning: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 20, marginBottom: 24 },
  blacklistModalBtns: { flexDirection: 'row', gap: 12, width: '100%' },
  blacklistCancelBtn: { flex: 1, borderWidth: 1, borderColor: '#333', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  blacklistCancelText: { color: COLORS.muted, fontSize: 15, fontWeight: '600' },
  blacklistProceedBtn: { flex: 1, backgroundColor: COLORS.red + 'CC', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  blacklistProceedText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
