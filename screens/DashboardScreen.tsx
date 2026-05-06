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
import { classifyLoans, classificationBorderColor, LoanClassification } from '../utils/overdueUtils';
import { formatAmount } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';

if (Platform.OS === 'android') UIManager.setLayoutAnimationEnabledExperimental?.(true);

type FilterTab = 'All' | 'Active' | 'Overdue' | 'Closed';
const FILTER_TABS: FilterTab[] = ['All', 'Active', 'Overdue', 'Closed'];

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
function greet() {
  const h = new Date().getHours();
  return h < 12 ? t('dashboard.greeting_morning') : h < 17 ? t('dashboard.greeting_afternoon') : t('dashboard.greeting_evening');
}
function monthLabel() {
  return new Date().toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}
const PAL = ['#D4A843','#22C55E','#3B82F6','#A855F7','#EF4444','#F97316','#06B6D4','#EC4899'];
function ac(name: string) {
  let h = 0; for (let i = 0; i < name.length; i++) h = name.charCodeAt(i) + ((h << 5) - h);
  return PAL[Math.abs(h) % PAL.length];
}

function getStatusLabel(loan: any, cls: LoanClassification | undefined): { label: string; color: string } {
  if (cls) {
    if (cls.classification === 'overdue')   return { label: t('common.overdue'),  color: '#EF4444' };
    if (cls.classification === 'due_soon')  return { label: t('common.due_soon'), color: '#EAB308' };
    if (cls.classification === 'completed') return { label: t('common.closed'),   color: '#888888' };
    return { label: t('loan_detail.active_status', { count: daysSince(loan.start_date) }), color: '#22C55E' };
  }
  if (loan.status === 'closed') return { label: t('common.closed'), color: '#888888' };
  const d = daysSince(loan.start_date);
  if (d > 30) return { label: t('common.overdue'), color: '#EF4444' };
  if (d <= 7)  return { label: t('common.due_soon'), color: '#EAB308' };
  return { label: t('loan_detail.active_status', { count: d }), color: '#22C55E' };
}

export default function DashboardScreen({ navigation }: any) {
  const { theme } = useTheme();
  const T = theme;

  const [loans, setLoans]             = useState<any[]>([]);
  const [userName, setUserName]       = useState('');
  const [refreshing, setRefreshing]   = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [collected, setCollected]     = useState(0);
  const [openSection, setOpenSection] = useState<'quick' | 'recent'>('recent');
  const [filterTab, setFilterTab]     = useState<FilterTab>('All');
  const [classifications, setClassifications] = useState<Record<string, LoanClassification>>({});

  const { isPro, loanCount, isAtLimit, upgradeToPro, refresh: rfsh } = useFreemium();

  const load = async () => {
    const user = await getCurrentUser(); if (!user) return;
    setUserName(user.name);
    const [{ data: lD }, { data: pD }, { data: schedD }] = await Promise.all([
      supabase.from('loans').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('payments').select('amount').eq('user_id', user.id).eq('note', monthLabel()),
      supabase.from('payment_schedule').select('*').eq('user_id', user.id),
    ]);
    const loanList = lD || [];
    setLoans(loanList);
    rfsh();
    setCollected((pD || []).reduce((s: number, p: any) => s + p.amount, 0));
    setClassifications(classifyLoans(loanList, schedD || []));
  };

  useFocusEffect(useCallback(() => { load(); }, []));
  const onRefresh = async () => { setRefreshing(true); await load(); setRefreshing(false); };
  const upgrade   = async () => { await upgradeToPro(); setShowUpgrade(false); };

  const toggle = (sec: 'quick' | 'recent') => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setOpenSection(sec);
  };

  const handleOverdueBannerPress = () => {
    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    setFilterTab('Overdue');
    setOpenSection('recent');
  };

  // ── Derived values ──────────────────────────────────────────────────────
  const uInit      = userName ? userName.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2) : '?';
  const active     = loans.filter(l => l.status !== 'closed');
  const totalLent  = active.reduce((s, l) => s + l.principal, 0);
  const totalMo    = active.reduce((s, l) => s + calcMonthly(l), 0);
  const colPct     = totalMo > 0 ? Math.min((collected / totalMo) * 100, 100) : 0;

  const overdueLoans   = loans.filter(l => classifications[l.id]?.classification === 'overdue');
  const dueSoonCount   = loans.filter(l => classifications[l.id]?.classification === 'due_soon').length;
  const closedCount    = loans.filter(l => l.status === 'closed').length;
  const totalOverdueAmt = overdueLoans.reduce((s, l) => s + (classifications[l.id]?.overdueAmount || 0), 0);
  const activeCurrencies = [...new Set(active.map(l => l.currency || 'INR'))];
  const hasMixedCurrencies = activeCurrencies.length > 1;

  const filteredLoans = loans.filter(l => {
    if (filterTab === 'Active')  return l.status !== 'closed';
    if (filterTab === 'Overdue') return classifications[l.id]?.classification === 'overdue';
    if (filterTab === 'Closed')  return l.status === 'closed';
    return true; // 'All'
  });

  const seenNames = new Set<string>();
  const quickList = active.filter(l => {
    const k = l.borrower_name.toLowerCase();
    if (seenNames.has(k)) return false; seenNames.add(k); return true;
  }).slice(0, 6);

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

          {/* Freemium bar */}
          {!isPro && (
            <TouchableOpacity style={[s.limit, { backgroundColor: T.gold + '18', borderColor: T.gold + '44' }]}
              onPress={() => setShowUpgrade(true)} activeOpacity={0.8}>
              <View style={s.limitRow}>
                <Text style={[s.limitTxt, { color: T.gold }]}>
                  {isAtLimit ? t('dashboard.limit_reached') : t('dashboard.loans_used', { count: loanCount, total: FREE_LOAN_LIMIT })}
                </Text>
                <Text style={[s.limitCta, { color: T.gold }]}>{t('common.upgrade')}</Text>
              </View>
              <View style={[s.limitTrack, { backgroundColor: T.divider }]}>
                <View style={[s.limitFill, { width: `${Math.min((loanCount / FREE_LOAN_LIMIT) * 100, 100)}%` as any,
                  backgroundColor: isAtLimit ? '#EF4444' : T.gold }]} />
              </View>
            </TouchableOpacity>
          )}

          {/* ── Overdue alert banner ────────────────────────────────────── */}
          {overdueLoans.length > 0 && (
            <TouchableOpacity
              style={s.overdueBanner}
              onPress={handleOverdueBannerPress}
              activeOpacity={0.85}
            >
              <View style={s.overdueBannerAccent} />
              <View style={s.overdueBannerBody}>
                <Text style={s.overdueBannerText}>
                  {t('dashboard.overdue_count', { count: overdueLoans.length })}
                </Text>
                <Text style={s.overdueBannerSub}>
                  {hasMixedCurrencies
                    ? t('dashboard.total_pending_mixed', { amount: fmt(totalOverdueAmt) })
                    : t('dashboard.total_pending', { amount: fmt(totalOverdueAmt) })}
                </Text>
              </View>
              <Text style={s.overdueBannerArrow}>›</Text>
            </TouchableOpacity>
          )}

          {/* Portfolio card */}
          <View style={[s.card, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
            <View style={s.cardHdr}>
              <Text style={[s.cardLbl, { color: T.textMuted }]}>{t('dashboard.total_lent')}</Text>
              <Text style={[s.cardChv, { color: T.textMuted }]}>∧</Text>
            </View>
            <Text style={[s.balance, { color: T.text }]} numberOfLines={1} adjustsFontSizeToFit>{fmt(totalLent)}</Text>
            <Text style={[s.balSub, { color: T.green }]}>
              {hasMixedCurrencies
                ? t('dashboard.per_month_mixed', { amount: fmt(totalMo) })
                : t('dashboard.per_month', { amount: fmt(totalMo) })}
            </Text>
            <View style={[s.divider, { backgroundColor: T.divider }]} />
            <View style={s.progHdr}>
              <Text style={[s.progLbl, { color: T.textMuted }]}>{t('dashboard.collection_target')}</Text>
              <Text style={[s.progLbl, { color: T.textMuted }]}>{fmt(totalMo)}</Text>
            </View>
            <View style={[s.progTrack, { backgroundColor: T.iconBtnBg }]}>
              <View style={[s.progFill, { width: `${colPct}%` as any, backgroundColor: T.green }]} />
            </View>
            <Text style={[s.progSub, { color: T.textMuted }]}>{t('dashboard.collected_this_month', { amount: fmt(collected) })}</Text>
            <View style={s.cardBtns}>
              <TouchableOpacity style={[s.cardBtn, { backgroundColor: T.pillBg, borderColor: T.pillBorder }]}
                activeOpacity={0.8}
                onPress={() => { if (!isPro && isAtLimit) { setShowUpgrade(true); return; } navigation.navigate('AddLoan'); }}>
                <Text style={[s.btnIcon, { color: T.text }]}>↙</Text>
                <Text style={[s.btnTxt, { color: T.text }]}>{t('dashboard.add_loan')}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[s.cardBtn, { backgroundColor: T.gold, borderColor: T.gold }]}
                activeOpacity={0.8}
                onPress={() => navigation.navigate('BorrowersTab' as never)}>
                <Text style={[s.btnIcon, { color: '#000' }]}>↗</Text>
                <Text style={[s.btnTxt, { color: '#000' }]}>{t('dashboard.borrowers')}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* ── Mini stats row ──────────────────────────────────────────── */}
          <View style={[s.statsRow, { marginHorizontal: 20, marginBottom: 22 }]}>
            <View style={[s.statChip, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
              <Text style={[s.statChipNum, { color: '#22C55E' }]}>{active.length}</Text>
              <Text style={[s.statChipLbl, { color: T.textMuted }]}>{t('common.active')}</Text>
            </View>
            <View style={[s.statChip, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
              <Text style={[s.statChipNum, { color: '#EAB308' }]}>{dueSoonCount}</Text>
              <Text style={[s.statChipLbl, { color: T.textMuted }]}>{t('common.due_soon')}</Text>
            </View>
            <View style={[s.statChip, { backgroundColor: '#1C0000', borderColor: '#EF444440' }]}>
              <Text style={[s.statChipNum, { color: '#EF4444' }]}>{overdueLoans.length}</Text>
              <Text style={[s.statChipLbl, { color: '#EF444488' }]}>{t('common.overdue')}</Text>
            </View>
            <View style={[s.statChip, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
              <Text style={[s.statChipNum, { color: T.textMuted }]}>{closedCount}</Text>
              <Text style={[s.statChipLbl, { color: T.textMuted }]}>{t('common.closed')}</Text>
            </View>
          </View>

          {/* Quick Send — accordion */}
          <View style={s.section}>
            <TouchableOpacity style={s.secHdr} onPress={() => toggle('quick')} activeOpacity={0.7}>
              <Text style={[s.secTitle, { color: T.text }]}>{t('dashboard.quick_send')}</Text>
              <View style={s.secRight}>
                {openSection === 'quick' && (
                  <TouchableOpacity onPress={() => navigation.navigate('BorrowersTab' as never)}>
                    <Text style={[s.viewAll, { color: T.gold }]}>{t('common.view_all')}</Text>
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
                  <Text style={[s.qLabel, { color: T.textMuted }]}>{t('dashboard.add')}</Text>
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

          {/* Loans list — accordion with filter tabs */}
          <View style={s.sectionEdge}>
            <TouchableOpacity style={s.secHdrPad} onPress={() => toggle('recent')} activeOpacity={0.7}>
              <Text style={[s.secTitle, { color: T.text }]}>
                {t('dashboard.loans')}
                {filterTab !== 'All' && (
                  <Text style={[s.secTitleFilter, { color: T.gold }]}> · {filterTab}</Text>
                )}
              </Text>
              <View style={s.secRight}>
                {openSection === 'recent' && (
                  <TouchableOpacity onPress={() => navigation.navigate('BorrowersTab' as never)}>
                    <Text style={[s.viewAll, { color: T.gold }]}>{t('common.view_all')}</Text>
                  </TouchableOpacity>
                )}
                <Text style={[s.chevron, { color: T.textMuted }, openSection === 'recent' && s.chevUp]}>⌄</Text>
              </View>
            </TouchableOpacity>

            {openSection === 'recent' && (
              <>
                {/* Filter tabs */}
                <View style={[s.filterRow, { paddingHorizontal: 20 }]}>
                  {FILTER_TABS.map(tab => {
                    const active = filterTab === tab;
                    const isOverdue = tab === 'Overdue';
                    return (
                      <TouchableOpacity
                        key={tab}
                        style={[
                          s.filterBtn,
                          active
                            ? isOverdue
                              ? { backgroundColor: '#1C0000', borderColor: '#EF444460' }
                              : { backgroundColor: T.gold, borderColor: T.gold }
                            : { backgroundColor: T.pillBg, borderColor: T.cardBorder },
                        ]}
                        onPress={() => setFilterTab(tab)}
                        activeOpacity={0.7}
                      >
                        <Text style={[
                          s.filterBtnText,
                          active
                            ? isOverdue ? { color: '#EF4444' } : { color: '#000' }
                            : { color: T.textMuted },
                        ]}>
                          {tab}
                          {tab === 'Overdue' && overdueLoans.length > 0 ? ` (${overdueLoans.length})` : ''}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {filteredLoans.length === 0 ? (
                  <View style={s.empty}>
                    <Text style={s.emptyIcon}>📋</Text>
                    <Text style={[s.emptyTitle, { color: T.text }]}>
                      {filterTab === 'All' ? t('dashboard.no_loans') : t('dashboard.no_filtered', { filter: filterTab.toLowerCase() })}
                    </Text>
                    <Text style={[s.emptyDesc, { color: T.textMuted }]}>
                      {filterTab === 'All' ? t('dashboard.tap_to_add') : t('dashboard.switch_tabs')}
                    </Text>
                    {filterTab === 'All' && (
                      <TouchableOpacity style={[s.emptyBtn, { backgroundColor: T.gold }]}
                        onPress={() => navigation.navigate('AddLoan')}>
                        <Text style={s.emptyBtnTxt}>{t('dashboard.add_first_loan')}</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                ) : (
                  <View style={[s.actList, { borderTopColor: T.divider }]}>
                    {filteredLoans.map((loan, i) => {
                      const c = ac(loan.borrower_name);
                      const cls = classifications[loan.id];
                      const { label, color } = getStatusLabel(loan, cls);
                      const borderColor = classificationBorderColor(cls);
                      const isLast = i === filteredLoans.length - 1;
                      return (
                        <TouchableOpacity
                          key={loan.id}
                          style={[
                            s.actRow,
                            { borderBottomColor: T.divider, borderLeftColor: borderColor, borderLeftWidth: 3 },
                            isLast && s.actLast,
                          ]}
                          onPress={() => navigation.navigate('LoanDetail', { loan })}
                          activeOpacity={0.7}
                        >
                          <View style={[s.actAv, { backgroundColor: c + '22', borderColor: c + '55' }]}>
                            <Text style={[s.actAvTxt, { color: c }]}>{initials(loan.borrower_name)}</Text>
                          </View>
                          <View style={s.actInfo}>
                            <Text style={[s.actName, { color: T.text }]} numberOfLines={1}>{loan.borrower_name}</Text>
                            <Text style={[s.actDate, { color: T.textMuted }]}>{fmtDate(loan.start_date)}</Text>
                          </View>
                          <View style={s.actRight}>
                            <Text style={s.actAmt}>-{formatAmount(loan.principal, loan.currency || 'INR')}</Text>
                            <View style={[s.statusPill, { backgroundColor: color + '20' }]}>
                              <Text style={[s.statusTxt, { color }]}>{label}</Text>
                            </View>
                          </View>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                )}
              </>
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

  // ── Overdue banner ──────────────────────────────────────────────────────
  overdueBanner: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#1C0000',
    borderRadius: 14, borderWidth: 1, borderColor: '#EF444430',
    marginHorizontal: 20, marginBottom: 16,
    overflow: 'hidden',
  },
  overdueBannerAccent: { width: 4, alignSelf: 'stretch', backgroundColor: '#EF4444' },
  overdueBannerBody: { flex: 1, paddingHorizontal: 14, paddingVertical: 12 },
  overdueBannerText: { color: '#EF4444', fontSize: 14, fontWeight: '800', marginBottom: 2 },
  overdueBannerSub: { color: '#EF444499', fontSize: 12, fontWeight: '500' },
  overdueBannerArrow: { color: '#EF4444', fontSize: 20, fontWeight: '700', paddingRight: 14 },

  card: { borderRadius: 24, paddingHorizontal: 22, paddingTop: 20, paddingBottom: 20, marginHorizontal: 20, marginBottom: 18, borderWidth: 1 },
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

  // ── Mini stats row ──────────────────────────────────────────────────────
  statsRow: { flexDirection: 'row', gap: 8 },
  statChip: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 12, alignItems: 'center' },
  statChipNum: { fontSize: 18, fontWeight: '800', marginBottom: 2 },
  statChipLbl: { fontSize: 10, fontWeight: '600' },

  section: { paddingHorizontal: 20, marginBottom: 22 },
  sectionEdge: { marginBottom: 22 },
  secHdr: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  secHdrPad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, marginBottom: 12 },
  secTitle: { fontSize: 18, fontWeight: '700' },
  secTitleFilter: { fontSize: 16, fontWeight: '600' },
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

  // ── Filter tabs ─────────────────────────────────────────────────────────
  filterRow: { flexDirection: 'row', gap: 8, marginBottom: 14, flexWrap: 'wrap' },
  filterBtn: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10, borderWidth: 1 },
  filterBtnText: { fontSize: 12, fontWeight: '700' },

  // ── Loan list ───────────────────────────────────────────────────────────
  actList: { borderTopWidth: 1 },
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
