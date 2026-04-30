import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  RefreshControl, LayoutAnimation, UIManager, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { useFreemium, FREE_LOAN_LIMIT } from '../hooks/useFreemium';
import { getCurrentUser } from '../hooks/useCurrentUser';
import UpgradeModal from '../components/UpgradeModal';
import TabScreenWrapper from '../components/TabScreenWrapper';
import { useTheme } from '../contexts/ThemeContext';

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

function calcMonthly(l: any) {
  const r = l.rate_frequency === 'yearly' ? l.interest_rate / 12 : l.interest_rate;
  return (l.principal * r) / 100;
}
function daysSince(d: string) {
  return Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
}
function initials(n: string) {
  return n.split(' ').map((w: string) => w[0]).join('').toUpperCase().slice(0, 2);
}
function fmt(n: number): string {
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(1)}Cr`;
  if (n >= 100000)   return `₹${(n / 100000).toFixed(1)}L`;
  if (n >= 1000)     return `₹${(n / 1000).toFixed(1)}K`;
  return `₹${n.toLocaleString()}`;
}
function fmtDate(s: string) {
  return new Date(s).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function loanStatus(l: any) {
  if (l.status === 'closed') return { label: 'Closed', color: '#888888' };
  const d = daysSince(l.start_date);
  if (d > 30) return { label: 'Overdue', color: '#EF4444' };
  if (d <= 7)  return { label: 'Due Soon', color: '#EAB308' };
  return { label: `Day ${d}`, color: '#22C55E' };
}
function greet() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning!' : h < 17 ? 'Good afternoon!' : 'Good evening!';
}
function monthLabel() {
  return new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}
const PAL = ['#D4A843','#22C55E','#3B82F6','#A855F7','#EF4444','#F97316','#06B6D4','#EC4899'];
function ac(name: string) {
  let h = 0; for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return PAL[Math.abs(h) % PAL.length];
}

export default function DashboardScreen({ navigation }: any) {
  const { theme } = useTheme();
  const [loans, setLoans]             = useState<any[]>([]);
  const [userName, setUserName]       = useState('');
  const [refreshing, setRefreshing]   = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [collected, setCollected]     = useState(0);
  const [openSection, setOpenSection] = useState<'quick' | 'recent'>('recent');
  const { isPro, loanCount, isAtLimit, upgradeToPro, refresh: rfsh } = useFreemium();

  const load = async () => {
    const user = await getCurrentUser(); if (!user) return;
    setUserName(user.name);
    const { data: lD } = await supabase.from('loans').select('*')
      .eq('user_id', user.id).order('created_at', { ascending: false });
    setLoans(lD || []); rfsh();
    const { data: pD } = await supabase.from('payments').select('amount')
      .eq('user_id', user.id).eq('note', monthLabel());
    setCollected((pD || []).reduce((s: number, p: any) => s + p.amount, 0));
  };

  useFocusEffect(useCallback(() => { load(); }, []));
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };
  const upgrade   = async () => { await upgradeToPro(); setShowUpgrade(false); };

  const toggle = (s: 'quick' | 'recent') => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenSection(s);
  };

  const uInit      = userName ? userName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) : '?';
  const active     = loans.filter(l => l.status !== 'closed');
  const totalLent  = active.reduce((s, l) => s + l.principal, 0);
  const totalMo    = active.reduce((s, l) => s + calcMonthly(l), 0);
  const colPct     = totalMo > 0 ? Math.min((collected / totalMo) * 100, 100) : 0;

  const seenNames = new Set<string>();
  const quickList = active.filter(l => {
    const k = l.borrower_name.toLowerCase();
    if (seenNames.has(k)) return false; seenNames.add(k); return true;
  }).slice(0, 6);

  const recent = loans.slice(0, 6);

  // Dynamic colors from theme
  const T = theme;

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: 'transparent' }]}>
      <UpgradeModal visible={showUpgrade} onClose={() => setShowUpgrade(false)} onUpgrade={upgrade} reason="limit" />
      <TabScreenWrapper>
        <ScrollView
          style={s.scroll}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={T.gold} />}
          contentContainerStyle={s.content}
        >
          {/* Header */}
          <View style={s.header}>
            <View style={{ flex: 1, marginRight: 12 }}>
              <Text style={[s.greet, { color: T.textSub }]}>{greet()}</Text>
              <Text style={[s.name, { color: T.text }]} numberOfLines={1}>{userName || 'there'}</Text>
            </View>
            <View style={s.hRight}>
              <TouchableOpacity style={[s.iconBtn, { backgroundColor: T.iconBtnBg, borderColor: T.iconBtnBorder }]}>
                <Text style={s.iconEmoji}>🔔</Text>
                {!isPro && isAtLimit && <View style={s.notifDot} />}
              </TouchableOpacity>
              <TouchableOpacity style={[s.avatar, { backgroundColor: T.gold }]}
                onPress={() => navigation.navigate('SettingsTab' as never)}>
                <Text style={s.avatarTxt}>{uInit}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Freemium */}
          {!isPro && (
            <TouchableOpacity style={[s.limit, { backgroundColor: T.gold + '18', borderColor: T.gold + '44' }]}
              onPress={() => setShowUpgrade(true)} activeOpacity={0.8}>
              <View style={s.limitRow}>
                <Text style={[s.limitTxt, { color: T.gold }]}>
                  {isAtLimit ? '🔒 Limit reached' : `📊 ${loanCount} / ${FREE_LOAN_LIMIT} loans used`}
                </Text>
                <Text style={[s.limitCta, { color: T.gold }]}>Upgrade ›</Text>
              </View>
              <View style={[s.limitTrack, { backgroundColor: T.divider }]}>
                <View style={[s.limitFill, { width: `${Math.min((loanCount / FREE_LOAN_LIMIT) * 100, 100)}%` as any,
                  backgroundColor: isAtLimit ? '#EF4444' : T.gold }]} />
              </View>
            </TouchableOpacity>
          )}

          {/* Portfolio card */}
          <View style={[s.card, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
            <View style={s.cardHdr}>
              <Text style={[s.cardLbl, { color: T.textMuted }]}>Total Lent</Text>
              <Text style={[s.cardChv, { color: T.textMuted }]}>∧</Text>
            </View>
            <Text style={[s.balance, { color: T.text }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(totalLent)}</Text>
            <Text style={[s.balSub, { color: T.green }]}>+{fmt(totalMo)} / month</Text>
            <View style={[s.divider, { backgroundColor: T.divider }]} />
            <View style={s.progHdr}>
              <Text style={[s.progLbl, { color: T.textMuted }]}>Collection target</Text>
              <Text style={[s.progLbl, { color: T.textMuted }]}>{fmt(totalMo)}</Text>
            </View>
            <View style={[s.progTrack, { backgroundColor: T.iconBtnBg }]}>
              <View style={[s.progFill, { width: `${colPct}%` as any, backgroundColor: T.green }]} />
            </View>
            <Text style={[s.progSub, { color: T.textMuted }]}>{fmt(collected)} collected this month</Text>
            <View style={s.cardBtns}>
              <TouchableOpacity style={[s.cardBtn, { backgroundColor: T.pillBg, borderColor: T.pillBorder }]}
                activeOpacity={0.8}
                onPress={() => { if (!isPro && isAtLimit) { setShowUpgrade(true); return; } navigation.navigate('AddLoan'); }}>
                <Text style={[s.btnIcon, { color: T.text }]}>↙</Text>
                <Text style={[s.btnTxt, { color: T.text }]}>Add Loan</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.cardBtn, { backgroundColor: T.gold, borderColor: T.gold }]}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('BorrowersTab' as never)}>
                <Text style={[s.btnIcon, { color: '#000' }]}>↗</Text>
                <Text style={[s.btnTxt, { color: '#000' }]}>Borrowers</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Quick Send — accordion */}
          <View style={s.section}>
            <TouchableOpacity style={s.secHdr} onPress={() => toggle('quick')} activeOpacity={0.7}>
              <Text style={[s.secTitle, { color: T.text }]}>Quick Send</Text>
              <View style={s.secRight}>
                {openSection === 'quick' && (
                  <TouchableOpacity onPress={() => navigation.navigate('BorrowersTab' as never)}>
                    <Text style={[s.viewAll, { color: T.gold }]}>View All</Text>
                  </TouchableOpacity>
                )}
                <Text style={[s.chevron, { color: T.textMuted }, openSection === 'quick' && s.chevUp]}>⌄</Text>
              </View>
            </TouchableOpacity>

            {openSection === 'quick' && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.quickRow}>
                <TouchableOpacity style={s.qItem}
                  onPress={() => { if (!isPro && isAtLimit) { setShowUpgrade(true); return; } navigation.navigate('AddLoan'); }}>
                  <View style={[s.addCircle, { backgroundColor: T.pillBg, borderColor: T.cardBorder }]}>
                    <View style={[s.plusH, { backgroundColor: T.text + 'AA' }]} />
                    <View style={[s.plusV, { backgroundColor: T.text + 'AA' }]} />
                  </View>
                  <Text style={[s.qLabel, { color: T.textMuted }]}>Add</Text>
                </TouchableOpacity>
                {quickList.map((loan, i) => {
                  const c = ac(loan.borrower_name);
                  return (
                    <TouchableOpacity key={i} style={s.qItem}
                      onPress={() => navigation.navigate('LoanDetail', { loan })}>
                      <View style={[s.bCircle, { backgroundColor: c + '28', borderColor: c + '60' }]}>
                        <Text style={[s.bCircleTxt, { color: c }]}>{initials(loan.borrower_name)}</Text>
                      </View>
                      <Text style={[s.qLabel, { color: T.textMuted }]} numberOfLines={1}>
                        {loan.borrower_name.split(' ')[0]}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            )}
          </View>

          {/* Recent Loans — accordion, edge-to-edge */}
          <View style={s.sectionEdge}>
            <TouchableOpacity style={s.secHdrPad} onPress={() => toggle('recent')} activeOpacity={0.7}>
              <Text style={[s.secTitle, { color: T.text }]}>Recent Loans</Text>
              <View style={s.secRight}>
                {openSection === 'recent' && (
                  <TouchableOpacity onPress={() => navigation.navigate('BorrowersTab' as never)}>
                    <Text style={[s.viewAll, { color: T.gold }]}>View All</Text>
                  </TouchableOpacity>
                )}
                <Text style={[s.chevron, { color: T.textMuted }, openSection === 'recent' && s.chevUp]}>⌄</Text>
              </View>
            </TouchableOpacity>

            {openSection === 'recent' && (
              recent.length === 0 ? (
                <View style={s.empty}>
                  <Text style={s.emptyIcon}>📋</Text>
                  <Text style={[s.emptyTitle, { color: T.text }]}>No loans yet</Text>
                  <Text style={[s.emptyDesc, { color: T.textMuted }]}>Tap + to add your first loan</Text>
                  <TouchableOpacity style={[s.emptyBtn, { backgroundColor: T.gold }]}
                    onPress={() => navigation.navigate('AddLoan')}>
                    <Text style={s.emptyBtnTxt}>+ Add First Loan</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View style={[s.actList, { borderTopColor: T.divider }]}>
                  {recent.map((loan, i) => {
                    const c = ac(loan.borrower_name);
                    const { label, color } = loanStatus(loan);
                    const isLast = i === recent.length - 1;
                    return (
                      <TouchableOpacity key={loan.id}
                        style={[s.actRow, { borderBottomColor: T.divider }, isLast && s.actLast]}
                        onPress={() => navigation.navigate('LoanDetail', { loan })} activeOpacity={0.7}>
                        <View style={[s.actAv, { backgroundColor: c + '22', borderColor: c + '55' }]}>
                          <Text style={[s.actAvTxt, { color: c }]}>{initials(loan.borrower_name)}</Text>
                        </View>
                        <View style={s.actInfo}>
                          <Text style={[s.actName, { color: T.text }]} numberOfLines={1}>{loan.borrower_name}</Text>
                          <Text style={[s.actDate, { color: T.textMuted }]}>{fmtDate(loan.start_date)}</Text>
                        </View>
                        <View style={s.actRight}>
                          <Text style={s.actAmt}>-{fmt(loan.principal)}</Text>
                          <View style={[s.statusPill, { backgroundColor: color + '20' }]}>
                            <Text style={[s.statusTxt, { color }]}>{label}</Text>
                          </View>
                        </View>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              )
            )}
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>
      </TabScreenWrapper>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },
  scroll: { flex: 1, backgroundColor: 'transparent' },
  content: { paddingBottom: 20 },

  header: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 20 },
  greet: { fontSize: 14, marginBottom: 2 },
  name: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  hRight: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4 },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  iconEmoji: { fontSize: 18 },
  notifDot: { position: 'absolute', top: 7, right: 7, width: 8, height: 8, borderRadius: 4, backgroundColor: '#EF4444', borderWidth: 1.5, borderColor: '#050C06' },
  avatar: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  avatarTxt: { color: '#000', fontSize: 13, fontWeight: '800' },

  limit: { borderRadius: 12, padding: 12, marginHorizontal: 20, marginBottom: 16, borderWidth: 1 },
  limitRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  limitTxt: { fontSize: 12, fontWeight: '600' },
  limitCta: { fontWeight: '800', fontSize: 12 },
  limitTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  limitFill: { height: '100%', borderRadius: 2 },

  card: { borderRadius: 24, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 20, marginHorizontal: 20, marginBottom: 26, borderWidth: 1 },
  cardHdr: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  cardLbl: { fontSize: 13 },
  cardChv: { fontSize: 16 },
  balance: { fontSize: 38, fontWeight: '800', letterSpacing: -1, marginBottom: 6 },
  balSub: { fontSize: 13, fontWeight: '600', marginBottom: 18 },
  divider: { height: 1, marginBottom: 14 },
  progHdr: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  progLbl: { fontSize: 12 },
  progTrack: { height: 5, borderRadius: 3, overflow: 'hidden', marginBottom: 8 },
  progFill: { height: '100%', borderRadius: 3 },
  progSub: { fontSize: 11, marginBottom: 20 },
  cardBtns: { flexDirection: 'row', gap: 10 },
  cardBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderRadius: 14, paddingVertical: 14, borderWidth: 1 },
  btnIcon: { fontSize: 17, fontWeight: '700' },
  btnTxt: { fontSize: 14, fontWeight: '700' },

  section: { paddingHorizontal: 20, marginBottom: 22 },
  sectionEdge: { marginBottom: 22 },
  secHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  secHdrPad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20 },
  secTitle: { fontSize: 18, fontWeight: '700' },
  secRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  viewAll: { fontSize: 13, fontWeight: '600' },
  chevron: { fontSize: 20 },
  chevUp: { transform: [{ rotate: '180deg' }] },

  quickRow: { gap: 18, paddingTop: 14 },
  qItem: { alignItems: 'center', gap: 8, width: 58 },
  addCircle: { width: 56, height: 56, borderRadius: 28, borderWidth: 1.5, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' },
  plusH: { position: 'absolute', width: 18, height: 2, borderRadius: 1 },
  plusV: { position: 'absolute', width: 2, height: 18, borderRadius: 1 },
  bCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  bCircleTxt: { fontSize: 18, fontWeight: '800' },
  qLabel: { fontSize: 11, fontWeight: '500', textAlign: 'center' },

  actList: { marginTop: 14, borderTopWidth: 1 },
  actRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 16, gap: 12, borderBottomWidth: 1 },
  actLast: { borderBottomWidth: 0 },
  actAv: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, flexShrink: 0 },
  actAvTxt: { fontSize: 15, fontWeight: '800' },
  actInfo: { flex: 1, minWidth: 0 },
  actName: { fontSize: 15, fontWeight: '700', marginBottom: 3 },
  actDate: { fontSize: 12 },
  actRight: { alignItems: 'flex-end', gap: 5, flexShrink: 0 },
  actAmt: { color: '#EF4444', fontSize: 14, fontWeight: '700' },
  statusPill: { borderRadius: 8, paddingHorizontal: 8, paddingVertical: 2 },
  statusTxt: { fontSize: 10, fontWeight: '700' },

  empty: { alignItems: 'center', paddingVertical: 36, paddingHorizontal: 20, gap: 10 },
  emptyIcon: { fontSize: 44 },
  emptyTitle: { fontSize: 17, fontWeight: '700' },
  emptyDesc: { fontSize: 13, textAlign: 'center' },
  emptyBtn: { paddingHorizontal: 22, paddingVertical: 13, borderRadius: 14, marginTop: 4 },
  emptyBtnTxt: { color: '#000', fontWeight: '800', fontSize: 14 },
});
