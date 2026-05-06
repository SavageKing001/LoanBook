import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView,
  TouchableOpacity, Switch, Modal
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleOverdueNotifications, cancelAllNotifications } from '../utils/notificationUtils';
import { CURRENCIES, getCurrencySymbol } from '../utils/currencyUtils';
import { t, LANGUAGES } from '../utils/i18nUtils';
import { useLanguage } from '../contexts/LanguageContext';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { useFreemium, FREE_LOAN_LIMIT } from '../hooks/useFreemium';
import UpgradeModal from '../components/UpgradeModal';
import HeaderBar from '../components/HeaderBar';
import TabScreenWrapper from '../components/TabScreenWrapper';
import { useTheme } from '../contexts/ThemeContext';

function ConfirmModal({ visible, title, message, confirmText, confirmDanger, onConfirm, onCancel }: any) {
  const { theme: T } = useTheme();
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.confirmOverlay}>
        <View style={[styles.confirmBox, { backgroundColor: 'rgba(8,22,12,0.96)', borderColor: 'rgba(255,255,255,0.12)' }]}>
          <Text style={[styles.confirmTitle, { color: T.text }]}>{title}</Text>
          <Text style={[styles.confirmMessage, { color: T.textMuted }]}>{message}</Text>
          <View style={styles.confirmBtns}>
            <TouchableOpacity style={[styles.confirmCancelBtn, { borderColor: T.cardBorder }]} onPress={onCancel}>
              <Text style={[styles.confirmCancelText, { color: T.textMuted }]}>{t('common.cancel')}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.confirmOkBtn, confirmDanger && styles.confirmDangerBtn]}
              onPress={onConfirm}
            >
              <Text style={[styles.confirmOkText, confirmDanger && styles.confirmDangerText]}>
                {confirmText || 'Confirm'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function SettingRow({ icon, label, value, onPress, danger, rightElement }: any) {
  const { theme: T } = useTheme();
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress && !rightElement}
    >
      <View style={styles.rowLeft}>
        <View style={[styles.rowIconBox, { backgroundColor: T.iconBtnBg }]}>
          <Text style={styles.rowIcon}>{icon}</Text>
        </View>
        <Text style={[styles.rowLabel, { color: T.text }, danger && { color: T.red }]}>{label}</Text>
      </View>
      {rightElement ? rightElement : (
        <View style={styles.rowRight}>
          {value ? <Text style={[styles.rowValue, { color: T.textMuted }]}>{value}</Text> : null}
          {onPress ? <Text style={[styles.rowChevron, { color: T.textMuted }]}>›</Text> : null}
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function SettingsScreen({ navigation }: any) {
  const { isDark, toggle: toggleTheme, theme: T } = useTheme();
  const { currentLanguage, changeLanguage } = useLanguage();
  const [showLanguagePicker, setShowLanguagePicker] = useState(false);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [notifInterest, setNotifInterest] = useState(true);
  const [notifOverdue, setNotifOverdue] = useState(true);
  const [notifWeekly, setNotifWeekly] = useState(false);
  const [defaultCurrency, setDefaultCurrency] = useState('INR');
  const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);

  const { isPro, loanCount, isAtLimit, upgradeToPro, refresh: refreshFreemium } = useFreemium();
  const [showUpgrade, setShowUpgrade] = useState(false);

  useFocusEffect(useCallback(() => {
    const load = async () => {
      const { data } = await supabase.auth.getUser();
      const u = data.user;
      const name =
        (typeof u?.user_metadata?.full_name === 'string' && u.user_metadata.full_name) ||
        (typeof u?.user_metadata?.name === 'string' && u.user_metadata.name) ||
        u?.email || '';
      const ni = await AsyncStorage.getItem('notif_interest');
      const no = await AsyncStorage.getItem('notif_overdue');
      const nw = await AsyncStorage.getItem('notif_weekly');
      const dc = await AsyncStorage.getItem('default_currency');
      setUserName(name);
      setUserEmail(u?.email || '');
      if (ni !== null) setNotifInterest(ni === 'true');
      if (no !== null) setNotifOverdue(no === 'true');
      if (nw !== null) setNotifWeekly(nw === 'true');
      if (dc !== null) setDefaultCurrency(dc);
    };
    load();
    refreshFreemium();
  }, []));

  const saveNotif = async (key: string, val: boolean) => {
    await AsyncStorage.setItem(key, String(val));
  };

  const handleNotifToggle = async (key: string, val: boolean) => {
    if (key === 'notif_interest') setNotifInterest(val);
    if (key === 'notif_overdue') setNotifOverdue(val);
    await saveNotif(key, val);

    const overdueOn = key === 'notif_overdue' ? val : notifOverdue;
    const interestOn = key === 'notif_interest' ? val : notifInterest;

    if (overdueOn || interestOn) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user?.id) {
        const { data: loans } = await supabase
          .from('loans').select('*').eq('user_id', user.id).eq('is_deleted', false);
        const { data: schedules } = await supabase
          .from('payment_schedule').select('*').eq('user_id', user.id);
        if (loans && schedules) await scheduleOverdueNotifications(loans, schedules);
      }
    } else {
      await cancelAllNotifications();
    }
  };

  const doLogout = async () => {
    setShowLogoutConfirm(false);
    await supabase.auth.signOut();
    navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
  };

  const doDeleteAccount = async () => {
    setShowDeleteConfirm(false);
    await supabase.auth.signOut();
    navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
  };

  const initials = userName
    ? userName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2)
    : '?';

  return (
    <SafeAreaView style={styles.safe}>
      <ConfirmModal
        visible={showLogoutConfirm}
        title={t('settings.logout_title')}
        message={t('settings.logout_msg')}
        confirmText={t('settings.logout_btn')}
        confirmDanger
        onConfirm={doLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />
      <ConfirmModal
        visible={showDeleteConfirm}
        title={t('settings.delete_title')}
        message={t('settings.delete_msg')}
        confirmText={t('settings.delete_btn')}
        confirmDanger
        onConfirm={doDeleteAccount}
        onCancel={() => setShowDeleteConfirm(false)}
      />

      <UpgradeModal
        visible={showUpgrade}
        onClose={() => setShowUpgrade(false)}
        onUpgrade={async () => { await upgradeToPro(); setShowUpgrade(false); }}
        reason="feature"
      />

      <Modal visible={showCurrencyPicker} transparent animationType="slide">
        <TouchableOpacity
          style={styles.currencyOverlay}
          activeOpacity={1}
          onPress={() => setShowCurrencyPicker(false)}
        >
          <View style={[styles.currencySheet, { backgroundColor: T.cardSolid, borderColor: T.cardBorder }]}>
            <Text style={[styles.currencySheetTitle, { color: T.text }]}>{t('settings.default_currency')}</Text>
            {CURRENCIES.map(cur => (
              <TouchableOpacity
                key={cur.code}
                style={[styles.currencyRow, { borderBottomColor: T.divider }, defaultCurrency === cur.code && { backgroundColor: T.gold + '18' }]}
                onPress={async () => {
                  setDefaultCurrency(cur.code);
                  await AsyncStorage.setItem('default_currency', cur.code);
                  setShowCurrencyPicker(false);
                }}
              >
                <Text style={[styles.currencySymbol, { color: defaultCurrency === cur.code ? T.gold : T.text }]}>{cur.symbol}</Text>
                <Text style={[styles.currencyCode, { color: T.text }]}>{cur.code}</Text>
                <Text style={[styles.currencyName, { color: T.textMuted }]}>{cur.name}</Text>
                {defaultCurrency === cur.code && <Text style={[styles.currencyCheck, { color: T.gold }]}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showLanguagePicker} transparent animationType="slide">
        <TouchableOpacity
          style={styles.currencyOverlay}
          activeOpacity={1}
          onPress={() => setShowLanguagePicker(false)}
        >
          <View style={[styles.currencySheet, { backgroundColor: T.cardSolid, borderColor: T.cardBorder }]}>
            <Text style={[styles.currencySheetTitle, { color: T.text }]}>{t('settings.select_language')}</Text>
            {LANGUAGES.map(lang => (
              <TouchableOpacity
                key={lang.code}
                style={[styles.currencyRow, { borderBottomColor: T.divider }, currentLanguage === lang.code && { backgroundColor: T.gold + '18' }]}
                onPress={() => { changeLanguage(lang.code); setShowLanguagePicker(false); }}
              >
                <Text style={[styles.currencyCode, { color: currentLanguage === lang.code ? T.gold : T.text }]}>{lang.code.toUpperCase()}</Text>
                <Text style={[styles.currencyName, { color: T.text }]}>{lang.native}</Text>
                {currentLanguage === lang.code && <Text style={[styles.currencyCheck, { color: T.gold }]}>✓</Text>}
              </TouchableOpacity>
            ))}
          </View>
        </TouchableOpacity>
      </Modal>

      <TabScreenWrapper intense>
        <HeaderBar title={t('settings.title')} initials={initials} />

        <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

          {/* Profile Card */}
          <View style={[styles.profileCard, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <View style={[styles.profileAvatar, { backgroundColor: T.gold }]}>
              <Text style={styles.profileAvatarText}>{initials}</Text>
            </View>
            <View style={styles.profileInfo}>
              <Text style={[styles.profileName, { color: T.text }]}>{userName || 'User'}</Text>
              <Text style={[styles.profilePhone, { color: T.textMuted }]}>{userEmail || 'No email'}</Text>
            </View>
            {isPro ? (
              <View style={[styles.proBadge, { backgroundColor: T.gold }]}>
                <Text style={styles.proBadgeText}>⭐ PRO</Text>
              </View>
            ) : (
              <View style={[styles.freeBadge, { backgroundColor: T.iconBtnBg, borderColor: T.cardBorder }]}>
                <Text style={[styles.freeBadgeText, { color: T.textMuted }]}>FREE</Text>
              </View>
            )}
          </View>

          {/* Upgrade */}
          {!isPro && (
            <TouchableOpacity style={[styles.upgradeCard, { borderColor: T.gold + '60' }]} activeOpacity={0.85} onPress={() => setShowUpgrade(true)}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.upgradeTitle, { color: T.gold }]}>{t('settings.upgrade_title')}</Text>
                <Text style={[styles.upgradeDesc, { color: T.textMuted }]}>{t('settings.upgrade_desc')}</Text>
                <View style={[styles.upgradeProgressTrack, { backgroundColor: T.divider, marginTop: 10 }]}>
                  <View style={[styles.upgradeProgressFill, {
                    width: `${Math.min((loanCount / FREE_LOAN_LIMIT) * 100, 100)}%` as any,
                    backgroundColor: isAtLimit ? COLORS.red : T.gold,
                  }]} />
                </View>
                <Text style={[styles.upgradeProgressLabel, { color: T.textMuted }]}>
                  {t('settings.loans_used', { count: loanCount, total: FREE_LOAN_LIMIT })}
                </Text>
              </View>
              <View style={styles.upgradePrice}>
                <Text style={[styles.upgradePriceText, { color: T.gold }]}>₹200</Text>
                <Text style={[styles.upgradePricePer, { color: T.textMuted }]}>/mo</Text>
              </View>
            </TouchableOpacity>
          )}

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>{t('settings.account')}</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="👤" label={t('settings.name')} value={userName || '—'} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="📧" label={t('settings.email')} value={userEmail || '—'} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🔑" label={t('settings.change_pin')} onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>{t('settings.appearance')}</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow
              icon={isDark ? '🌙' : '☀️'}
              label={isDark ? t('settings.dark_mode') : t('settings.light_mode')}
              rightElement={
                <Switch
                  value={isDark}
                  onValueChange={toggleTheme}
                  trackColor={{ false: '#D1FAE5', true: T.gold }}
                  thumbColor="#fff"
                />
              }
            />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow
              icon="💱"
              label={t('settings.default_currency')}
              value={`${getCurrencySymbol(defaultCurrency)} ${defaultCurrency}`}
              onPress={() => setShowCurrencyPicker(true)}
            />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow
              icon="🌐"
              label={t('settings.language')}
              value={LANGUAGES.find(l => l.code === currentLanguage)?.native ?? 'English'}
              onPress={() => setShowLanguagePicker(true)}
            />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>{t('settings.notifications')}</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow
              icon="💰"
              label={t('settings.interest_reminders')}
              rightElement={
                <Switch
                  value={notifInterest}
                  onValueChange={v => handleNotifToggle('notif_interest', v)}
                  trackColor={{ false: T.divider, true: T.gold }}
                  thumbColor="#fff"
                />
              }
            />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow
              icon="⚠️"
              label={t('settings.overdue_alerts')}
              rightElement={
                <Switch
                  value={notifOverdue}
                  onValueChange={v => handleNotifToggle('notif_overdue', v)}
                  trackColor={{ false: T.divider, true: T.gold }}
                  thumbColor="#fff"
                />
              }
            />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow
              icon="📊"
              label={t('settings.weekly_summary')}
              rightElement={
                <Switch
                  value={notifWeekly}
                  onValueChange={v => { setNotifWeekly(v); saveNotif('notif_weekly', v); }}
                  trackColor={{ false: T.divider, true: T.gold }}
                  thumbColor="#fff"
                />
              }
            />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>{t('settings.data_privacy')}</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="📤" label={t('settings.export_csv')} onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="☁️" label={t('settings.backup_cloud')} onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🔒" label={t('settings.privacy_policy')} onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>{t('settings.support')}</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="💬" label={t('settings.chat_support')} onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="⭐" label={t('settings.rate_app')} onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="📢" label={t('settings.share_friends')} onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="📋" label={t('settings.terms')} onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>{t('settings.app')}</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="📱" label={t('settings.version')} value={t('settings.version_number')} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🔄" label={t('settings.check_updates')} onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>{t('settings.account_actions')}</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="🚪" label={t('settings.logout')} danger onPress={() => setShowLogoutConfirm(true)} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🗑️" label={t('settings.delete_account')} danger onPress={() => setShowDeleteConfirm(true)} />
          </View>

          <Text style={[styles.footer, { color: T.textMuted }]}>{t('settings.footer')}</Text>
          <View style={{ height: 40 }} />
        </ScrollView>
      </TabScreenWrapper>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },
  container: { flex: 1, paddingHorizontal: 16, backgroundColor: 'transparent' },

  profileCard: { flexDirection: 'row', alignItems: 'center', borderRadius: 16, padding: 16, marginTop: 12, marginBottom: 12, borderWidth: 1, gap: 14 },
  profileAvatar: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  profileAvatarText: { color: '#000', fontWeight: '800', fontSize: 18 },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 17, fontWeight: '700' },
  profilePhone: { fontSize: 13, marginTop: 2 },
  proBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  proBadgeText: { color: '#000', fontSize: 11, fontWeight: '800' },
  freeBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, borderWidth: 1 },
  freeBadgeText: { fontSize: 11, fontWeight: '700' },

  upgradeCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#1A1200', borderRadius: 16, padding: 16, marginBottom: 20, borderWidth: 1 },
  upgradeTitle: { fontSize: 15, fontWeight: '700', marginBottom: 4 },
  upgradeDesc: { fontSize: 12 },
  upgradePrice: { flexDirection: 'row', alignItems: 'flex-end', gap: 1, marginLeft: 12 },
  upgradePriceText: { fontSize: 26, fontWeight: '800' },
  upgradePricePer: { fontSize: 12, marginBottom: 4 },
  upgradeProgressTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  upgradeProgressFill: { height: '100%', borderRadius: 2 },
  upgradeProgressLabel: { fontSize: 10, marginTop: 4 },

  sectionLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 1, marginBottom: 8, marginTop: 4 },
  card: { borderRadius: 14, marginBottom: 20, borderWidth: 1, overflow: 'hidden' },
  rowDivider: { height: 1, marginLeft: 56 },

  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 14 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowIconBox: { width: 32, height: 32, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  rowIcon: { fontSize: 16 },
  rowLabel: { fontSize: 15 },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowValue: { fontSize: 14 },
  rowChevron: { fontSize: 20 },

  footer: { fontSize: 12, textAlign: 'center', marginTop: 4 },
  currencyOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  currencySheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, borderWidth: 1 },
  currencySheetTitle: { fontSize: 16, fontWeight: '700', marginBottom: 16, textAlign: 'center' },
  currencyRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1 },
  currencySymbol: { fontSize: 18, fontWeight: '700', width: 30, textAlign: 'center' },
  currencyCode: { fontSize: 14, fontWeight: '700', width: 40 },
  currencyName: { flex: 1, fontSize: 14 },
  currencyCheck: { fontSize: 16, fontWeight: '800' },

  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  confirmBox: { borderRadius: 20, padding: 24, width: '100%', borderWidth: 1 },
  confirmTitle: { fontSize: 18, fontWeight: '800', marginBottom: 10 },
  confirmMessage: { fontSize: 14, lineHeight: 22, marginBottom: 24 },
  confirmBtns: { flexDirection: 'row', gap: 12 },
  confirmCancelBtn: { flex: 1, borderWidth: 1, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmCancelText: { fontSize: 15, fontWeight: '600' },
  confirmOkBtn: { flex: 1, backgroundColor: COLORS.gold, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmOkText: { color: '#000', fontSize: 15, fontWeight: '800' },
  confirmDangerBtn: { backgroundColor: COLORS.red },
  confirmDangerText: { color: '#fff' },
});
