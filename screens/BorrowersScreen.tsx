import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  TextInput, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import HeaderBar from '../components/HeaderBar';
import TabScreenWrapper from '../components/TabScreenWrapper';
import { useTheme } from '../contexts/ThemeContext';
import { classifyLoans } from '../utils/overdueUtils';
import { formatAmount } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';

function calcMonthly(loan: any) {
  const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
  return (loan.principal * rate) / 100;
}

function initials(name: string) {
  return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
}

const AVATAR_PALETTE = [
  '#D4A843', '#22C55E', '#3B82F6', '#A855F7',
  '#EF4444', '#F97316', '#06B6D4', '#EC4899',
];

function avatarColor(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  return AVATAR_PALETTE[Math.abs(hash) % AVATAR_PALETTE.length];
}

interface BorrowerSummary {
  borrowerId: string | null;
  name: string;
  phone: string;
  rating: number;
  isBlacklisted: boolean;
  blacklistReason: string;
  activeLoans: number;
  closedLoans: number;
  totalPrincipal: number;
  totalMonthly: number;
  totalCollected: number;
  overdueCount: number;
  loans: any[];
}

export default function BorrowersScreen({ navigation }: any) {
  const { theme: T } = useTheme();
  const [borrowers, setBorrowers] = useState<BorrowerSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  useFocusEffect(useCallback(() => {
    const load = async () => {
      setLoading(true);
      try {
        const user = await getCurrentUser();
        if (!user) { setLoading(false); return; }

        const [{ data: loans }, { data: payments }, { data: schedData }, { data: borrowerRecords }] = await Promise.all([
          supabase.from('loans').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
          supabase.from('payments').select('*').eq('user_id', user.id),
          supabase.from('payment_schedule').select('*').eq('user_id', user.id),
          supabase.from('borrowers').select('id,name,phone,rating,is_blacklisted,blacklist_reason').eq('user_id', user.id),
        ]);

        const loanList = loans || [];
        const paymentList = payments || [];
        const classifications = classifyLoans(loanList, schedData || []);

        // Build a lookup: phone → borrower record (from borrowers table)
        const borrowerByPhone: Record<string, any> = {};
        const borrowerByName: Record<string, any> = {};
        for (const b of (borrowerRecords || [])) {
          if (b.phone) borrowerByPhone[b.phone.trim()] = b;
          borrowerByName[b.name?.trim()?.toLowerCase()] = b;
        }

        const map: Record<string, BorrowerSummary> = {};
        for (const loan of loanList) {
          const key = loan.borrower_name.trim().toLowerCase();
          if (!map[key]) {
            const loanPhone = loan.phone || '';
            // Match borrower record by phone first, then by name
            const rec = (loanPhone && borrowerByPhone[loanPhone.trim()])
              || borrowerByName[key]
              || null;
            map[key] = {
              borrowerId: rec?.id ?? null,
              name: loan.borrower_name,
              phone: loanPhone,
              rating: rec?.rating ?? 3,
              isBlacklisted: rec?.is_blacklisted ?? false,
              blacklistReason: rec?.blacklist_reason ?? '',
              activeLoans: 0,
              closedLoans: 0,
              totalPrincipal: 0,
              totalMonthly: 0,
              totalCollected: 0,
              overdueCount: 0,
              loans: [],
            };
          }
          if (classifications[loan.id]?.classification === 'overdue') {
            map[key].overdueCount += 1;
          }
          map[key].loans.push(loan);
          if (loan.status === 'closed') {
            map[key].closedLoans += 1;
          } else {
            map[key].activeLoans += 1;
            map[key].totalPrincipal += loan.principal;
            map[key].totalMonthly += calcMonthly(loan);
          }
          const loanPayments = paymentList.filter((p: any) => p.loan_id === loan.id);
          map[key].totalCollected += loanPayments.reduce((s: number, p: any) => s + p.amount, 0);
        }

        setBorrowers(Object.values(map).sort((a, b) => b.activeLoans - a.activeLoans));
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []));

  const filtered = borrowers.filter(b => {
    const q = search.trim().toLowerCase();
    return !q || b.name.toLowerCase().includes(q) || b.phone.includes(q);
  });

  const totalActive   = borrowers.reduce((s, b) => s + b.activeLoans, 0);
  const totalLent     = borrowers.reduce((s, b) => s + b.totalPrincipal, 0);
  const totalMonthly  = borrowers.reduce((s, b) => s + b.totalMonthly, 0);

  const handleBorrowerPress = (b: BorrowerSummary) => {
    if (b.borrowerId) {
      navigation.navigate('BorrowerDetail', { borrowerId: b.borrowerId });
    } else if (b.loans.length === 1) {
      navigation.navigate('LoanDetail', { loan: b.loans[0] });
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <TabScreenWrapper intense>
        <HeaderBar title={t('borrowers.title')} initials="?" />

        {loading ? (
          <View style={s.center}>
            <ActivityIndicator color={T.gold} size="large" />
          </View>
        ) : (
          <ScrollView
            style={s.container}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={s.scrollContent}
          >
            {/* Summary card */}
            <View style={[s.summaryCard, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
              <View style={s.summaryCardHeader}>
                <Text style={[s.summaryCardLabel, { color: T.textMuted }]}>{t('borrowers.portfolio')}</Text>
                <View style={[s.borrowerCountPill, { backgroundColor: T.gold + '22', borderColor: T.gold + '44' }]}>
                  <Text style={[s.borrowerCountText, { color: T.gold }]}>
                    {t('borrowers.borrower_count', { count: borrowers.length })}
                  </Text>
                </View>
              </View>
              <Text style={[s.summaryBigValue, { color: T.text }]}>{formatAmount(totalLent)}</Text>
              <Text style={[s.summaryGrowth, { color: T.green }]}>{t('borrowers.expected_monthly', { amount: formatAmount(totalMonthly) })}</Text>
              <View style={[s.summaryStatsRow, { backgroundColor: 'rgba(0,0,0,0.25)' }]}>
                <View style={s.summaryStat}>
                  <Text style={[s.summaryStatValue, { color: T.text }]}>{totalActive}</Text>
                  <Text style={[s.summaryStatLabel, { color: T.textMuted }]}>{t('borrowers.active_loans')}</Text>
                </View>
                <View style={[s.summaryStatDivider, { backgroundColor: T.divider }]} />
                <View style={s.summaryStat}>
                  <Text style={[s.summaryStatValue, { color: T.text }]}>{borrowers.length}</Text>
                  <Text style={[s.summaryStatLabel, { color: T.textMuted }]}>{t('borrowers.borrowers_stat')}</Text>
                </View>
                <View style={[s.summaryStatDivider, { backgroundColor: T.divider }]} />
                <View style={s.summaryStat}>
                  <Text style={[s.summaryStatValue, { color: T.gold }]}>{formatAmount(totalMonthly)}</Text>
                  <Text style={[s.summaryStatLabel, { color: T.textMuted }]}>{t('borrowers.per_month')}</Text>
                </View>
              </View>
            </View>

            {/* Quick access circles */}
            {borrowers.length > 0 && (
              <View style={s.section}>
                <View style={s.sectionHeader}>
                  <Text style={[s.sectionTitle, { color: T.text }]}>{t('borrowers.quick_access')}</Text>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={s.quickScroll}
                >
                  {borrowers.slice(0, 8).map((b, i) => {
                    const color = avatarColor(b.name);
                    return (
                      <TouchableOpacity key={i} style={s.quickItem} onPress={() => handleBorrowerPress(b)}>
                        <View style={[s.quickCircle, { backgroundColor: color + '22', borderColor: color + '55' }]}>
                          <Text style={[s.quickCircleText, { color }]}>{initials(b.name)}</Text>
                        </View>
                        <Text style={[s.quickLabel, { color: T.textMuted }]} numberOfLines={1}>
                          {b.name.split(' ')[0]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            {/* Search */}
            <View style={[s.searchBar, { backgroundColor: 'rgba(0,0,0,0.30)', borderColor: 'rgba(255,255,255,0.09)' }]}>
              <Text style={s.searchIcon}>🔍</Text>
              <TextInput
                style={[s.searchInput, { color: T.text }]}
                placeholder={t('borrowers.search_placeholder')}
                placeholderTextColor={T.textMuted}
                value={search}
                onChangeText={setSearch}
              />
              {search.length > 0 && (
                <TouchableOpacity onPress={() => setSearch('')}>
                  <Text style={[s.searchClear, { color: T.textMuted }]}>✕</Text>
                </TouchableOpacity>
              )}
            </View>

            {/* Tab bar */}
            <View style={[s.tabBar, { borderBottomColor: T.cardBorder }]}>
              <View style={s.tabItem}>
                <View style={s.tabLabelRow}>
                  <Text style={[s.tabLabelActive, { color: T.text }]}>{t('borrowers.all')}</Text>
                  <View style={[s.tabBadgeActive, { backgroundColor: T.gold }]}>
                    <Text style={s.tabBadgeTextActive}>{filtered.length}</Text>
                  </View>
                </View>
                <View style={[s.tabUnderline, { backgroundColor: T.gold }]} />
              </View>
              {totalActive > 0 && (
                <View style={[s.tabItem, { marginLeft: 24 }]}>
                  <View style={s.tabLabelRow}>
                    <Text style={[s.tabLabel, { color: T.textMuted }]}>{t('common.active')}</Text>
                    <View style={[s.tabBadge, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
                      <Text style={[s.tabBadgeText, { color: T.textMuted }]}>{totalActive}</Text>
                    </View>
                  </View>
                </View>
              )}
            </View>

            {/* Borrower list */}
            {filtered.length === 0 ? (
              <View style={s.emptyState}>
                <Text style={s.emptyIcon}>{search ? '🔍' : '👥'}</Text>
                <Text style={[s.emptyTitle, { color: T.text }]}>
                  {search ? t('borrowers.no_results', { query: search }) : t('borrowers.no_borrowers')}
                </Text>
                <Text style={[s.emptyDesc, { color: T.textMuted }]}>
                  {search ? t('borrowers.try_different') : t('borrowers.no_borrowers_desc')}
                </Text>
              </View>
            ) : (
              <View style={[s.listSection, { backgroundColor: 'rgba(0,0,0,0.30)', borderColor: 'rgba(255,255,255,0.09)' }]}>
                {filtered.map((b, i) => {
                  const color = avatarColor(b.name);
                  const isLast = i === filtered.length - 1;
                  const activeLoanCurrencies = [...new Set(b.loans.filter((l: any) => l.status !== 'closed').map((l: any) => l.currency || 'INR'))];
                  const displayCurrency = activeLoanCurrencies.length === 1 ? activeLoanCurrencies[0] : 'INR';
                  const isMixedCurrency = activeLoanCurrencies.length > 1;
                  return (
                    <TouchableOpacity
                      key={i}
                      style={[
                        s.borrowerRow,
                        isLast && s.borrowerRowLast,
                        { borderBottomColor: T.divider },
                        b.isBlacklisted && s.borrowerRowBlacklisted,
                      ]}
                      onPress={() => handleBorrowerPress(b)}
                      activeOpacity={0.7}
                    >
                      <View style={[s.avatar, { backgroundColor: color + '22', borderColor: color + '44' }]}>
                        <Text style={[s.avatarText, { color }]}>{initials(b.name)}</Text>
                      </View>
                      <View style={s.borrowerInfo}>
                        <View style={s.borrowerNameRow}>
                          <Text style={[s.borrowerName, { color: T.text }]} numberOfLines={1}>{b.name}</Text>
                          {b.isBlacklisted && (
                            <View style={s.blacklistBadge}>
                              <Text style={s.blacklistBadgeText}>🚫</Text>
                            </View>
                          )}
                        </View>
                        {/* Star rating */}
                        <View style={s.starsRow}>
                          {[1, 2, 3, 4, 5].map(star => (
                            <Text key={star} style={[s.starIcon, { color: star <= b.rating ? '#D4A843' : '#888888' }]}>★</Text>
                          ))}
                        </View>
                      </View>
                      <View style={s.borrowerRight}>
                        {b.totalMonthly > 0 && (
                          <Text style={[s.borrowerAmount, { color: T.gold }]}>{formatAmount(b.totalMonthly, displayCurrency)}{isMixedCurrency ? '*' : ''}/mo</Text>
                        )}
                        <View style={s.badgeRow}>
                          {b.overdueCount > 0 && (
                            <View style={[s.overdueBadge, { backgroundColor: '#1C000088', borderColor: '#EF444455' }]}>
                              <Text style={[s.overdueBadgeText, { color: '#EF4444' }]}>{t('borrowers.overdue_badge', { count: b.overdueCount })}</Text>
                            </View>
                          )}
                          {b.activeLoans > 0 && (
                            <View style={[s.activeBadge, { backgroundColor: T.green + '18', borderColor: T.green + '44' }]}>
                              <Text style={[s.activeBadgeText, { color: T.green }]}>{t('borrowers.active_badge', { count: b.activeLoans })}</Text>
                            </View>
                          )}
                          {b.closedLoans > 0 && b.activeLoans === 0 && (
                            <View style={[s.closedBadge, { backgroundColor: T.iconBtnBg }]}>
                              <Text style={[s.closedBadgeText, { color: T.textMuted }]}>{t('common.closed')}</Text>
                            </View>
                          )}
                        </View>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <View style={{ height: 20 }} />
          </ScrollView>
        )}
      </TabScreenWrapper>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 20 },

  summaryCard: { borderRadius: 22, padding: 20, marginBottom: 22, borderWidth: 1 },
  summaryCardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 },
  summaryCardLabel: { fontSize: 12, fontWeight: '600', letterSpacing: 0.5 },
  borrowerCountPill: { borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
  borrowerCountText: { fontSize: 11, fontWeight: '700' },
  summaryBigValue: { fontSize: 36, fontWeight: '800', letterSpacing: -1, marginBottom: 6 },
  summaryGrowth: { fontSize: 13, fontWeight: '600', marginBottom: 18 },
  summaryStatsRow: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, padding: 14 },
  summaryStat: { flex: 1, alignItems: 'center' },
  summaryStatValue: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  summaryStatLabel: { fontSize: 10, fontWeight: '600' },
  summaryStatDivider: { width: 1, height: 32 },

  section: { marginBottom: 18 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  quickScroll: { gap: 14, paddingRight: 4 },
  quickItem: { alignItems: 'center', gap: 6, width: 54 },
  quickCircle: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  quickCircleText: { fontSize: 17, fontWeight: '800' },
  quickLabel: { fontSize: 10, fontWeight: '500', textAlign: 'center' },

  searchBar: { flexDirection: 'row', alignItems: 'center', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, marginBottom: 12, borderWidth: 1, gap: 10 },
  searchIcon: { fontSize: 16 },
  searchInput: { flex: 1, fontSize: 14 },
  searchClear: { fontSize: 16, paddingHorizontal: 4 },

  tabBar: { flexDirection: 'row', marginBottom: 16, borderBottomWidth: 1, paddingBottom: 0 },
  tabItem: { paddingBottom: 12, position: 'relative' },
  tabLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tabLabel: { fontSize: 15, fontWeight: '600' },
  tabLabelActive: { fontSize: 15, fontWeight: '700' },
  tabBadge: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1 },
  tabBadgeActive: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 },
  tabBadgeText: { fontSize: 11, fontWeight: '700' },
  tabBadgeTextActive: { color: '#000', fontSize: 11, fontWeight: '700' },
  tabUnderline: { position: 'absolute', bottom: -1, left: 0, right: 0, height: 2.5, borderRadius: 2, zIndex: 1 },

  listSection: { borderRadius: 18, borderWidth: 1, overflow: 'hidden' },
  borrowerRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12, borderBottomWidth: 1 },
  borrowerRowLast: { borderBottomWidth: 0 },
  borrowerRowBlacklisted: { borderLeftWidth: 3, borderLeftColor: '#EF4444', paddingLeft: 13 },
  avatar: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, flexShrink: 0 },
  avatarText: { fontSize: 16, fontWeight: '800' },
  borrowerInfo: { flex: 1, minWidth: 0 },
  borrowerNameRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 },
  borrowerName: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  borrowerSub: { fontSize: 12 },
  starsRow: { flexDirection: 'row', gap: 1 },
  starIcon: { fontSize: 11 },
  blacklistBadge: { backgroundColor: '#EF444422', borderWidth: 1, borderColor: '#EF444455', borderRadius: 6, paddingHorizontal: 5, paddingVertical: 1 },
  blacklistBadgeText: { fontSize: 10 },
  borrowerRight: { alignItems: 'flex-end', gap: 5, flexShrink: 0 },
  borrowerAmount: { fontSize: 13, fontWeight: '700' },
  badgeRow: { flexDirection: 'row', gap: 4 },
  overdueBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  overdueBadgeText: { fontSize: 10, fontWeight: '700' },
  activeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1 },
  activeBadgeText: { fontSize: 10, fontWeight: '700' },
  closedBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  closedBadgeText: { fontSize: 10, fontWeight: '700' },

  emptyState: { alignItems: 'center', paddingVertical: 60, gap: 10 },
  emptyIcon: { fontSize: 52 },
  emptyTitle: { fontSize: 18, fontWeight: '700' },
  emptyDesc: { fontSize: 13, textAlign: 'center', lineHeight: 20 },
});
