import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView,
  TouchableOpacity, Switch, Modal
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { scheduleOverdueNotifications, cancelAllNotifications } from '../utils/notificationUtils';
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
              <Text style={[styles.confirmCancelText, { color: T.textMuted }]}>Cancel</Text>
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
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const [notifInterest, setNotifInterest] = useState(true);
  const [notifOverdue, setNotifOverdue] = useState(true);
  const [notifWeekly, setNotifWeekly] = useState(false);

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
      setUserName(name);
      setUserEmail(u?.email || '');
      if (ni !== null) setNotifInterest(ni === 'true');
      if (no !== null) setNotifOverdue(no === 'true');
      if (nw !== null) setNotifWeekly(nw === 'true');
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
        title="Log Out"
        message="Are you sure you want to log out of LoanBook?"
        confirmText="Log Out"
        confirmDanger
        onConfirm={doLogout}
        onCancel={() => setShowLogoutConfirm(false)}
      />
      <ConfirmModal
        visible={showDeleteConfirm}
        title="Delete Account"
        message="This will permanently delete your account and all local data. Your Supabase data will remain. This cannot be undone."
        confirmText="Delete"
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

      <TabScreenWrapper intense>
        <HeaderBar title="Settings" initials={initials} />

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
                <Text style={[styles.upgradeTitle, { color: T.gold }]}>⭐ Upgrade to LoanBook Pro</Text>
                <Text style={[styles.upgradeDesc, { color: T.textMuted }]}>Unlimited loans • PDF export • WhatsApp reminders</Text>
                <View style={[styles.upgradeProgressTrack, { backgroundColor: T.divider, marginTop: 10 }]}>
                  <View style={[styles.upgradeProgressFill, {
                    width: `${Math.min((loanCount / FREE_LOAN_LIMIT) * 100, 100)}%` as any,
                    backgroundColor: isAtLimit ? COLORS.red : T.gold,
                  }]} />
                </View>
                <Text style={[styles.upgradeProgressLabel, { color: T.textMuted }]}>
                  {loanCount} / {FREE_LOAN_LIMIT} loans used
                </Text>
              </View>
              <View style={styles.upgradePrice}>
                <Text style={[styles.upgradePriceText, { color: T.gold }]}>₹200</Text>
                <Text style={[styles.upgradePricePer, { color: T.textMuted }]}>/mo</Text>
              </View>
            </TouchableOpacity>
          )}

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>ACCOUNT</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="👤" label="Name" value={userName || '—'} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="📧" label="Email" value={userEmail || '—'} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🔑" label="Change PIN / Password" onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>APPEARANCE</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow
              icon={isDark ? '🌙' : '☀️'}
              label={isDark ? 'Dark Mode' : 'Light Mode'}
              rightElement={
                <Switch
                  value={isDark}
                  onValueChange={toggleTheme}
                  trackColor={{ false: '#D1FAE5', true: T.gold }}
                  thumbColor="#fff"
                />
              }
            />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>NOTIFICATIONS</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow
              icon="💰"
              label="Interest Due Reminders"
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
              label="Overdue Loan Alerts"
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
              label="Weekly Summary"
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

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>DATA & PRIVACY</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="📤" label="Export All Data (CSV)" onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="☁️" label="Backup to Cloud" onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🔒" label="Privacy Policy" onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>SUPPORT</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="💬" label="Chat with Support" onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="⭐" label="Rate LoanBook" onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="📢" label="Share with Friends" onPress={() => {}} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="📋" label="Terms of Service" onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>APP</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="📱" label="Version" value="1.0.0 (Beta)" />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🔄" label="Check for Updates" onPress={() => {}} />
          </View>

          <Text style={[styles.sectionLabel, { color: T.textMuted }]}>ACCOUNT ACTIONS</Text>
          <View style={[styles.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <SettingRow icon="🚪" label="Log Out" danger onPress={() => setShowLogoutConfirm(true)} />
            <View style={[styles.rowDivider, { backgroundColor: T.divider }]} />
            <SettingRow icon="🗑️" label="Delete Account" danger onPress={() => setShowDeleteConfirm(true)} />
          </View>

          <Text style={[styles.footer, { color: T.textMuted }]}>LoanBook • Made with ❤️ for informal lenders</Text>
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
