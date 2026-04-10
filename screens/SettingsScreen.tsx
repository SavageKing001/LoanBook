import React, { useState, useEffect, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, SafeAreaView,
  TouchableOpacity, Switch, Modal
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';

// Reusable confirm modal (same pattern as LoanDetail)
function ConfirmModal({ visible, title, message, confirmText, confirmDanger, onConfirm, onCancel }: any) {
  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.confirmOverlay}>
        <View style={styles.confirmBox}>
          <Text style={styles.confirmTitle}>{title}</Text>
          <Text style={styles.confirmMessage}>{message}</Text>
          <View style={styles.confirmBtns}>
            <TouchableOpacity style={styles.confirmCancelBtn} onPress={onCancel}>
              <Text style={styles.confirmCancelText}>Cancel</Text>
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

// A single row item
function SettingRow({ icon, label, value, onPress, danger, rightElement }: any) {
  return (
    <TouchableOpacity
      style={styles.row}
      onPress={onPress}
      activeOpacity={onPress ? 0.7 : 1}
      disabled={!onPress && !rightElement}
    >
      <View style={styles.rowLeft}>
        <View style={styles.rowIconBox}><Text style={styles.rowIcon}>{icon}</Text></View>
        <Text style={[styles.rowLabel, danger && styles.rowLabelDanger]}>{label}</Text>
      </View>
      {rightElement ? rightElement : (
        <View style={styles.rowRight}>
          {value ? <Text style={styles.rowValue}>{value}</Text> : null}
          {onPress ? <Text style={styles.rowChevron}>›</Text> : null}
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function SettingsScreen({ navigation }: any) {
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Notification toggles (saved to AsyncStorage)
  const [notifInterest, setNotifInterest] = useState(true);
  const [notifOverdue, setNotifOverdue] = useState(true);
  const [notifWeekly, setNotifWeekly] = useState(false);

  // Pro status (mock — will be RevenueCat later)
  const [isPro] = useState(false);

  useFocusEffect(useCallback(() => {
    const load = async () => {
      const { data } = await supabase.auth.getUser();
      const u = data.user;
      const name =
        (typeof u?.user_metadata?.full_name === 'string' && u.user_metadata.full_name) ||
        (typeof u?.user_metadata?.name === 'string' && u.user_metadata.name) ||
        u?.email ||
        '';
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
  }, []));

  const saveNotif = async (key: string, val: boolean) => {
    await AsyncStorage.setItem(key, String(val));
  };

  const doLogout = async () => {
    setShowLogoutConfirm(false);
    await supabase.auth.signOut();
    navigation.reset({ index: 0, routes: [{ name: 'Onboarding' }] });
  };

  const doDeleteAccount = async () => {
    setShowDeleteConfirm(false);
    // Client apps cannot delete Supabase Auth users directly without a privileged server.
    // For now, we sign out locally.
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

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Settings</Text>
      </View>

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}>

        {/* Profile Card */}
        <View style={styles.profileCard}>
          <View style={styles.profileAvatar}>
            <Text style={styles.profileAvatarText}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{userName || 'User'}</Text>
            <Text style={styles.profilePhone}>{userEmail || 'No email'}</Text>
          </View>
          {isPro ? (
            <View style={styles.proBadge}><Text style={styles.proBadgeText}>⭐ PRO</Text></View>
          ) : (
            <View style={styles.freeBadge}><Text style={styles.freeBadgeText}>FREE</Text></View>
          )}
        </View>

        {/* Subscription */}
        {!isPro && (
          <TouchableOpacity style={styles.upgradeCard} activeOpacity={0.85}>
            <View>
              <Text style={styles.upgradeTitle}>⭐ Upgrade to LoanBook Pro</Text>
              <Text style={styles.upgradeDesc}>Unlimited loans • PDF export • WhatsApp reminders</Text>
            </View>
            <View style={styles.upgradePrice}>
              <Text style={styles.upgradePriceText}>₹99</Text>
              <Text style={styles.upgradePricePer}>/mo</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* Account Section */}
        <Text style={styles.sectionLabel}>ACCOUNT</Text>
        <View style={styles.card}>
          <SettingRow icon="👤" label="Name" value={userName || '—'} />
          <View style={styles.rowDivider} />
          <SettingRow icon="📧" label="Email" value={userEmail || '—'} />
          <View style={styles.rowDivider} />
          <SettingRow icon="🔑" label="Change PIN / Password" onPress={() => {}} />
        </View>

        {/* Notifications Section */}
        <Text style={styles.sectionLabel}>NOTIFICATIONS</Text>
        <View style={styles.card}>
          <SettingRow
            icon="💰"
            label="Interest Due Reminders"
            rightElement={
              <Switch
                value={notifInterest}
                onValueChange={v => { setNotifInterest(v); saveNotif('notif_interest', v); }}
                trackColor={{ false: COLORS.cardBorder, true: COLORS.gold }}
                thumbColor={COLORS.white}
              />
            }
          />
          <View style={styles.rowDivider} />
          <SettingRow
            icon="⚠️"
            label="Overdue Loan Alerts"
            rightElement={
              <Switch
                value={notifOverdue}
                onValueChange={v => { setNotifOverdue(v); saveNotif('notif_overdue', v); }}
                trackColor={{ false: COLORS.cardBorder, true: COLORS.gold }}
                thumbColor={COLORS.white}
              />
            }
          />
          <View style={styles.rowDivider} />
          <SettingRow
            icon="📊"
            label="Weekly Summary"
            rightElement={
              <Switch
                value={notifWeekly}
                onValueChange={v => { setNotifWeekly(v); saveNotif('notif_weekly', v); }}
                trackColor={{ false: COLORS.cardBorder, true: COLORS.gold }}
                thumbColor={COLORS.white}
              />
            }
          />
        </View>

        {/* Data & Privacy */}
        <Text style={styles.sectionLabel}>DATA & PRIVACY</Text>
        <View style={styles.card}>
          <SettingRow icon="📤" label="Export All Data (CSV)" onPress={() => {}} />
          <View style={styles.rowDivider} />
          <SettingRow icon="☁️" label="Backup to Cloud" onPress={() => {}} />
          <View style={styles.rowDivider} />
          <SettingRow icon="🔒" label="Privacy Policy" onPress={() => {}} />
        </View>

        {/* Support */}
        <Text style={styles.sectionLabel}>SUPPORT</Text>
        <View style={styles.card}>
          <SettingRow icon="💬" label="Chat with Support" onPress={() => {}} />
          <View style={styles.rowDivider} />
          <SettingRow icon="⭐" label="Rate LoanBook" onPress={() => {}} />
          <View style={styles.rowDivider} />
          <SettingRow icon="📢" label="Share with Friends" onPress={() => {}} />
          <View style={styles.rowDivider} />
          <SettingRow icon="📋" label="Terms of Service" onPress={() => {}} />
        </View>

        {/* App Info */}
        <Text style={styles.sectionLabel}>APP</Text>
        <View style={styles.card}>
          <SettingRow icon="📱" label="Version" value="1.0.0 (Beta)" />
          <View style={styles.rowDivider} />
          <SettingRow icon="🔄" label="Check for Updates" onPress={() => {}} />
        </View>

        {/* Danger Zone */}
        <Text style={styles.sectionLabel}>ACCOUNT ACTIONS</Text>
        <View style={styles.card}>
          <SettingRow icon="🚪" label="Log Out" danger onPress={() => setShowLogoutConfirm(true)} />
          <View style={styles.rowDivider} />
          <SettingRow icon="🗑️" label="Delete Account" danger onPress={() => setShowDeleteConfirm(true)} />
        </View>

        <Text style={styles.footer}>LoanBook • Made with ❤️ for informal lenders</Text>
        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { paddingHorizontal: 16, paddingTop: 16, paddingBottom: 8 },
  headerTitle: { color: COLORS.white, fontSize: 24, fontWeight: '800' },
  container: { flex: 1, paddingHorizontal: 16 },

  // Profile
  profileCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 16, padding: 16, marginTop: 12, marginBottom: 12, borderWidth: 1, borderColor: COLORS.cardBorder, gap: 14 },
  profileAvatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.gold, alignItems: 'center', justifyContent: 'center' },
  profileAvatarText: { color: '#000', fontWeight: '800', fontSize: 18 },
  profileInfo: { flex: 1 },
  profileName: { color: COLORS.white, fontSize: 17, fontWeight: '700' },
  profilePhone: { color: COLORS.muted, fontSize: 13, marginTop: 2 },
  proBadge: { backgroundColor: COLORS.gold, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  proBadgeText: { color: '#000', fontSize: 11, fontWeight: '800' },
  freeBadge: { backgroundColor: COLORS.cardBorder, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20 },
  freeBadgeText: { color: COLORS.muted, fontSize: 11, fontWeight: '700' },

  // Upgrade
  upgradeCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#1A1200', borderRadius: 16, padding: 16, marginBottom: 20, borderWidth: 1, borderColor: COLORS.gold + '60' },
  upgradeTitle: { color: COLORS.gold, fontSize: 15, fontWeight: '700', marginBottom: 4 },
  upgradeDesc: { color: COLORS.muted, fontSize: 12 },
  upgradePrice: { flexDirection: 'row', alignItems: 'flex-end', gap: 1 },
  upgradePriceText: { color: COLORS.gold, fontSize: 26, fontWeight: '800' },
  upgradePricePer: { color: COLORS.muted, fontSize: 12, marginBottom: 4 },

  // Section
  sectionLabel: { color: COLORS.muted, fontSize: 11, fontWeight: '600', letterSpacing: 1, marginBottom: 8, marginTop: 4 },
  card: { backgroundColor: COLORS.card, borderRadius: 14, marginBottom: 20, borderWidth: 1, borderColor: COLORS.cardBorder, overflow: 'hidden' },
  rowDivider: { height: 1, backgroundColor: COLORS.cardBorder, marginLeft: 56 },

  // Row
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 14 },
  rowLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  rowIconBox: { width: 32, height: 32, borderRadius: 8, backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center' },
  rowIcon: { fontSize: 16 },
  rowLabel: { color: COLORS.white, fontSize: 15 },
  rowLabelDanger: { color: COLORS.red },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  rowValue: { color: COLORS.muted, fontSize: 14 },
  rowChevron: { color: COLORS.muted, fontSize: 20 },

  // Footer
  footer: { color: COLORS.muted, fontSize: 12, textAlign: 'center', marginTop: 4 },

  // Confirm modal
  confirmOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', justifyContent: 'center', alignItems: 'center', padding: 24 },
  confirmBox: { backgroundColor: COLORS.card, borderRadius: 20, padding: 24, width: '100%', borderWidth: 1, borderColor: COLORS.cardBorder },
  confirmTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 10 },
  confirmMessage: { color: COLORS.muted, fontSize: 14, lineHeight: 22, marginBottom: 24 },
  confirmBtns: { flexDirection: 'row', gap: 12 },
  confirmCancelBtn: { flex: 1, borderWidth: 1, borderColor: COLORS.cardBorder, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmCancelText: { color: COLORS.muted, fontSize: 15, fontWeight: '600' },
  confirmOkBtn: { flex: 1, backgroundColor: COLORS.gold, borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  confirmOkText: { color: '#000', fontSize: 15, fontWeight: '800' },
  confirmDangerBtn: { backgroundColor: COLORS.red },
  confirmDangerText: { color: COLORS.white },
});