import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, ActivityIndicator,
  TouchableOpacity, Dimensions, Modal,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import Svg, {
  Path, Line, Circle, Rect,
  Text as SvgText, Defs,
  LinearGradient as SvgGradient, Stop,
} from 'react-native-svg';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import HeaderBar from '../components/HeaderBar';
import TabScreenWrapper from '../components/TabScreenWrapper';
import { useTheme } from '../contexts/ThemeContext';
import { useFreemium } from '../hooks/useFreemium';
import UpgradeModal from '../components/UpgradeModal';
import { exportLoansCSV } from '../utils/exportUtils';
import { formatAmount, getCurrencySymbol } from '../utils/currencyUtils';
import { t } from '../utils/i18nUtils';

const { width: SCREEN_W } = Dimensions.get('window');
const CHART_OUTER_W = SCREEN_W - 64;  // card has 32px horizontal padding total
const CHART_H = 170;
const PAD = { t: 14, r: 12, b: 30, l: 42 };
const PLOT_W = CHART_OUTER_W - PAD.l - PAD.r;
const PLOT_H = CHART_H - PAD.t - PAD.b;

function calcMonthly(loan: any) {
  const rate = loan.rate_frequency === 'yearly' ? loan.interest_rate / 12 : loan.interest_rate;
  return (loan.principal * rate) / 100;
}

function formatShort(n: number): string {
  if (n >= 100000) return `${(n / 100000).toFixed(0)}L`;
  if (n >= 1000)   return `${(n / 1000).toFixed(0)}k`;
  return String(n);
}

function formatDateTime(s: string) {
  const d = new Date(s);
  return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

function smoothPath(pts: [number, number][]): string {
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const cpx = (x0 + x1) / 2;
    d += ` C ${cpx.toFixed(1)} ${y0.toFixed(1)} ${cpx.toFixed(1)} ${y1.toFixed(1)} ${x1.toFixed(1)} ${y1.toFixed(1)}`;
  }
  return d;
}

function BudgetChart({ monthData }: {
  monthData: { label: string; expected: number; collected: number }[];
}) {
  const allVals = monthData.flatMap(d => [d.expected, d.collected]).filter(v => v > 0);
  const maxVal = allVals.length > 0 ? Math.max(...allVals) * 1.15 : 1000;
  const minVal = 0;
  const range  = maxVal - minVal || 1;

  const toX = (i: number) => PAD.l + (i / Math.max(monthData.length - 1, 1)) * PLOT_W;
  const toY = (v: number) => PAD.t + PLOT_H - ((v - minVal) / range) * PLOT_H;

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map(p => minVal + p * range);

  const expPts: [number, number][] = monthData.map((d, i) => [toX(i), toY(d.expected)]);
  const colPts: [number, number][] = monthData.map((d, i) => [toX(i), toY(d.collected)]);

  // Tooltip at the most recent month with data
  const tooltipIdx = monthData.reduce(
    (best, d, i) => (d.collected > 0 || d.expected > 0) ? i : best, 0
  );
  const tipX  = toX(tooltipIdx);
  const tipYE = toY(monthData[tooltipIdx].expected);
  const tipYC = toY(monthData[tooltipIdx].collected);

  return (
    <Svg width={CHART_OUTER_W} height={CHART_H}>
      <Defs>
        <SvgGradient id="fillE" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={COLORS.gold} stopOpacity="0.18" />
          <Stop offset="1" stopColor={COLORS.gold} stopOpacity="0" />
        </SvgGradient>
        <SvgGradient id="fillC" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={COLORS.green} stopOpacity="0.14" />
          <Stop offset="1" stopColor={COLORS.green} stopOpacity="0" />
        </SvgGradient>
      </Defs>

      {/* ── Y-axis grid lines & labels ── */}
      {yTicks.map((tick, i) => {
        const y = toY(tick);
        return (
          <React.Fragment key={i}>
            <Line
              x1={PAD.l} y1={y} x2={PAD.l + PLOT_W} y2={y}
              stroke="rgba(255,255,255,0.06)" strokeWidth={1}
              strokeDasharray={i === 0 ? undefined : '4,5'}
            />
            <SvgText
              x={PAD.l - 6} y={y + 4}
              textAnchor="end" fill="rgba(255,255,255,0.35)" fontSize={9}
            >
              {formatShort(tick)}
            </SvgText>
          </React.Fragment>
        );
      })}

      {/* ── X-axis labels ── */}
      {monthData.map((d, i) => (
        <SvgText
          key={i} x={toX(i)} y={CHART_H - 6}
          textAnchor="middle" fill="rgba(255,255,255,0.35)" fontSize={9}
        >
          {d.label}
        </SvgText>
      ))}

      {/* ── Area fills ── */}
      {expPts.length >= 2 && (
        <Path
          d={`${smoothPath(expPts)} L ${expPts[expPts.length - 1][0]} ${PAD.t + PLOT_H} L ${expPts[0][0]} ${PAD.t + PLOT_H} Z`}
          fill="url(#fillE)"
        />
      )}
      {colPts.length >= 2 && (
        <Path
          d={`${smoothPath(colPts)} L ${colPts[colPts.length - 1][0]} ${PAD.t + PLOT_H} L ${colPts[0][0]} ${PAD.t + PLOT_H} Z`}
          fill="url(#fillC)"
        />
      )}

      {/* ── Smooth lines ── */}
      {expPts.length >= 2 && (
        <Path d={smoothPath(expPts)} stroke={COLORS.gold} strokeWidth={2.5} fill="none" strokeLinecap="round" />
      )}
      {colPts.length >= 2 && (
        <Path d={smoothPath(colPts)} stroke={COLORS.green} strokeWidth={2.5} fill="none" strokeLinecap="round" />
      )}

      {/* ── Tooltip vertical dashed line ── */}
      <Line
        x1={tipX} y1={PAD.t} x2={tipX} y2={PAD.t + PLOT_H}
        stroke="rgba(255,255,255,0.18)" strokeWidth={1} strokeDasharray="4,4"
      />

      {/* ── Data point dots ── */}
      {expPts.map(([x, y], i) => (
        <Circle key={`e${i}`} cx={x} cy={y} r={i === tooltipIdx ? 5 : 3}
          fill={i === tooltipIdx ? COLORS.gold : '#111813'}
          stroke={COLORS.gold} strokeWidth={2} />
      ))}
      {colPts.map(([x, y], i) => (
        <Circle key={`c${i}`} cx={x} cy={y} r={i === tooltipIdx ? 5 : 3}
          fill={i === tooltipIdx ? COLORS.green : '#111813'}
          stroke={COLORS.green} strokeWidth={2} />
      ))}

      {/* ── Tooltip box ── */}
      {(monthData[tooltipIdx].expected > 0 || monthData[tooltipIdx].collected > 0) && (() => {
        const boxW = 120;
        const boxH = 58;
        const boxX = Math.min(tipX - boxW / 2, CHART_OUTER_W - boxW - 4);
        const boxY = PAD.t + 4;
        return (
          <>
            <Rect x={boxX} y={boxY} width={boxW} height={boxH} rx={8}
              fill="#1A2218" stroke="rgba(255,255,255,0.10)" strokeWidth={1} />
            <SvgText x={boxX + 10} y={boxY + 16}
              fill="rgba(255,255,255,0.70)" fontSize={9} fontWeight="600">
              {monthData[tooltipIdx].label}, 2026
            </SvgText>
            <Circle cx={boxX + 14} cy={boxY + 30} r={4} fill={COLORS.gold} />
            <SvgText x={boxX + 24} y={boxY + 34} fill={COLORS.white} fontSize={10} fontWeight="700">
              {formatAmount(monthData[tooltipIdx].expected)}
            </SvgText>
            <Circle cx={boxX + 14} cy={boxY + 46} r={4} fill={COLORS.green} />
            <SvgText x={boxX + 24} y={boxY + 50} fill={COLORS.white} fontSize={10} fontWeight="700">
              {formatAmount(monthData[tooltipIdx].collected)}
            </SvgText>
          </>
        );
      })()}
    </Svg>
  );
}

export default function ReportsScreen() {
  const { theme: T } = useTheme();
  const [loans, setLoans] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showUpgrade, setShowUpgrade] = useState(false);
  const [exporting, setExporting] = useState(false);
  const { isPro, upgradeToPro } = useFreemium();

  useFocusEffect(useCallback(() => {
    const load = async () => {
      setLoading(true);
      try {
        const user = await getCurrentUser();
        if (!user) { setLoading(false); return; }
        const { data: lD } = await supabase.from('loans').select('*')
          .eq('user_id', user.id).order('created_at', { ascending: false });
        const { data: pD } = await supabase.from('payments').select('*')
          .eq('user_id', user.id).order('payment_date', { ascending: false });
        setLoans(lD || []);
        setPayments(pD || []);
      } catch (e) { console.error(e); }
      finally { setLoading(false); }
    };
    load();
  }, []));

  const handleExportPress = () => {
    if (!isPro) { setShowUpgrade(true); return; }
    setShowExportModal(true);
  };

  const handleExportCSV = async () => {
    setShowExportModal(false);
    setExporting(true);
    try {
      await exportLoansCSV(loans, payments);
    } catch (e) {
      console.error('[ReportsScreen] exportCSV error:', e);
    } finally {
      setExporting(false);
    }
  };

  const activeLoans = loans.filter(l => l.status === 'active');
  const totalMonthlyInterest = activeLoans.reduce((s, l) => s + calcMonthly(l), 0);
  const totalCollected = payments.reduce((s, p) => s + p.amount, 0);
  const totalLent = activeLoans.reduce((s, l) => s + l.principal, 0);
  const hasMixedCurrencies = new Set(activeLoans.map(l => l.currency || 'INR')).size > 1;

  // Build 6-month chart data
  const monthData = (() => {
    const result = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date();
      d.setDate(1);
      d.setMonth(d.getMonth() - i);
      const key   = d.toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
      const label = d.toLocaleDateString('en-GB', { month: 'short' });
      const collected = payments.filter(p => p.note === key)
        .reduce((s, p) => s + p.amount, 0);
      result.push({ label, expected: totalMonthlyInterest, collected });
    }
    return result;
  })();

  // Recent payments for the transaction list
  const recentPayments = payments.slice(0, 8);

  return (
    <SafeAreaView style={styles.safe}>
      <TabScreenWrapper intense>

      <UpgradeModal
        visible={showUpgrade}
        reason="feature"
        onClose={() => setShowUpgrade(false)}
        onUpgrade={upgradeToPro}
      />

      {/* Export format picker */}
      <Modal visible={showExportModal} transparent animationType="fade">
        <View style={styles.exportOverlay}>
          <View style={styles.exportBox}>
            <Text style={styles.exportTitle}>{t('reports.export_title')}</Text>
            <Text style={styles.exportSub}>{t('reports.export_sub')}</Text>
            <TouchableOpacity style={styles.exportOption} onPress={handleExportCSV}>
              <Text style={styles.exportOptionIcon}>📊</Text>
              <View style={{ flex: 1 }}>
                <Text style={styles.exportOptionTitle}>{t('reports.csv_title')}</Text>
                <Text style={styles.exportOptionSub}>{t('reports.csv_sub')}</Text>
              </View>
              <Text style={styles.exportOptionArrow}>→</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.exportCancel} onPress={() => setShowExportModal(false)}>
              <Text style={styles.exportCancelText}>{t('common.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <HeaderBar title={t('reports.title')} initials="?" />
      <View style={styles.exportRow}>
        <TouchableOpacity style={styles.exportBtn} onPress={handleExportPress} disabled={exporting}>
          {exporting
            ? <ActivityIndicator color={COLORS.gold} size="small" />
            : <><Text style={styles.exportBtnText}>{t(exporting ? 'reports.exporting' : 'reports.export')}</Text></>}
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={T.gold} size="large" /></View>
      ) : (<>

      <ScrollView style={styles.container} showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}>

        {/* ── My Budget chart card ── */}
        <View style={styles.chartCard}>
          <View style={styles.chartCardHeader}>
            <Text style={styles.chartCardTitle}>{t('reports.portfolio')}</Text>
            <View style={styles.periodPill}>
              <Text style={styles.periodPillText}>{t('reports.monthly_label')}</Text>
            </View>
          </View>

          <BudgetChart monthData={monthData} />

          {/* Legend */}
          <View style={styles.legend}>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: COLORS.gold }]} />
              <Text style={styles.legendLabel}>{t('reports.expected')}</Text>
            </View>
            <View style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: COLORS.green }]} />
              <Text style={styles.legendLabel}>{t('reports.collected_legend')}</Text>
            </View>
          </View>
        </View>

        {/* ── Overview stats ── */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Text style={styles.statCardIcon}>💰</Text>
            <Text style={styles.statCardValue}>{formatAmount(totalLent)}</Text>
            <Text style={styles.statCardLabel}>{t('reports.total_lent')}{hasMixedCurrencies ? '*' : ''}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statCardIcon}>📈</Text>
            <Text style={[styles.statCardValue, { color: COLORS.gold }]}>
              {formatAmount(totalMonthlyInterest)}
            </Text>
            <Text style={styles.statCardLabel}>{t('reports.monthly_interest')}{hasMixedCurrencies ? '*' : ''}</Text>
          </View>
          <View style={styles.statCard}>
            <Text style={styles.statCardIcon}>✅</Text>
            <Text style={[styles.statCardValue, { color: COLORS.green }]}>
              {formatAmount(totalCollected)}
            </Text>
            <Text style={styles.statCardLabel}>{t('reports.total_collected')}{hasMixedCurrencies ? '*' : ''}</Text>
          </View>
        </View>
        {hasMixedCurrencies && (
          <Text style={styles.mixedCurrencyNote}>{t('reports.mixed_note')}</Text>
        )}

        {/* ── Recent Transactions ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('reports.recent_transactions')}</Text>
            <TouchableOpacity>
              <Text style={styles.viewAll}>{t('reports.view_all')}</Text>
            </TouchableOpacity>
          </View>

          {recentPayments.length === 0 ? (
            <View style={styles.emptyTx}>
              <Text style={styles.emptyTxText}>{t('reports.no_payments')}</Text>
            </View>
          ) : (
            <View style={styles.txList}>
              {recentPayments.map((p, i) => {
                const name = p.borrower_name || 'Unknown';
                const initStr = name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
                const isLast = i === recentPayments.length - 1;
                return (
                  <View key={p.id || i}
                    style={[styles.txRow, isLast && styles.txRowLast]}>
                    <View style={styles.txAvatar}>
                      <Text style={styles.txAvatarText}>{initStr}</Text>
                    </View>
                    <View style={styles.txInfo}>
                      <Text style={styles.txName} numberOfLines={1}>
                        {name}
                      </Text>
                      <Text style={styles.txDate}>
                        {p.payment_date ? formatDateTime(p.payment_date) : p.note || '—'}
                      </Text>
                    </View>
                    <Text style={styles.txAmount}>+{formatAmount(p.amount, loans.find((l: any) => l.id === p.loan_id)?.currency || 'INR')}</Text>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        {/* ── Loan list summary ── */}
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>{t('reports.all_loans')}</Text>
          </View>
          {loans.length === 0 ? (
            <Text style={styles.emptyTxText}>{t('reports.no_loans')}</Text>
          ) : (
            <View style={styles.txList}>
              {loans.map((loan, i) => {
                const monthly = calcMonthly(loan);
                const loanPayments = payments.filter(p => p.loan_id === loan.id);
                const collected = loanPayments.reduce((s, p) => s + p.amount, 0);
                const isLast = i === loans.length - 1;
                const initStr = loan.borrower_name.split(' ')
                  .map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
                return (
                  <View key={loan.id}
                    style={[styles.txRow, isLast && styles.txRowLast]}>
                    <View style={[styles.txAvatar,
                      loan.status === 'active'
                        ? { backgroundColor: COLORS.green + '20', borderColor: COLORS.green + '40' }
                        : { backgroundColor: 'rgba(255,255,255,0.06)', borderColor: 'rgba(255,255,255,0.10)' }]}>
                      <Text style={[styles.txAvatarText,
                        { color: loan.status === 'active' ? COLORS.green : COLORS.muted }]}>
                        {initStr}
                      </Text>
                    </View>
                    <View style={styles.txInfo}>
                      <Text style={styles.txName} numberOfLines={1}>
                        {loan.borrower_name}
                      </Text>
                      <Text style={styles.txDate}>
                        {formatAmount(loan.principal, loan.currency || 'INR')} · {loan.interest_rate}%
                        · {formatAmount(collected, loan.currency || 'INR')} collected
                      </Text>
                    </View>
                    <View style={styles.txRight}>
                      <Text style={[styles.txAmount, { color: COLORS.gold }]}>
                        {formatAmount(monthly, loan.currency || 'INR')}/mo
                      </Text>
                      <View style={[styles.statusDot,
                        { backgroundColor: loan.status === 'active' ? COLORS.green : COLORS.muted }]} />
                    </View>
                  </View>
                );
              })}
            </View>
          )}
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
      </>)}
      </TabScreenWrapper>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: 'transparent' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  container: { flex: 1, backgroundColor: 'transparent' },
  scrollContent: { paddingHorizontal: 20, paddingBottom: 20 },

  // Export row
  exportRow: { flexDirection: 'row', justifyContent: 'flex-end', paddingHorizontal: 16, marginBottom: 8 },
  exportBtn: {
    paddingHorizontal: 14, paddingVertical: 7,
    backgroundColor: COLORS.gold + '22', borderRadius: 10,
    borderWidth: 1, borderColor: COLORS.gold + '55',
    flexDirection: 'row', alignItems: 'center', gap: 4,
  },
  exportBtnText: { color: COLORS.gold, fontSize: 13, fontWeight: '700' },

  // Export modal
  exportOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.85)', justifyContent: 'flex-end', padding: 16 },
  exportBox: {
    backgroundColor: '#111111', borderRadius: 22, padding: 24,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
  },
  exportTitle: { color: COLORS.white, fontSize: 18, fontWeight: '800', marginBottom: 4 },
  exportSub: { color: COLORS.muted, fontSize: 13, marginBottom: 20 },
  exportOption: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14,
    padding: 16, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)',
  },
  exportOptionIcon: { fontSize: 26 },
  exportOptionTitle: { color: COLORS.white, fontSize: 15, fontWeight: '700', marginBottom: 2 },
  exportOptionSub: { color: COLORS.muted, fontSize: 12 },
  exportOptionArrow: { color: COLORS.gold, fontSize: 18, fontWeight: '700' },
  exportCancel: {
    alignItems: 'center', paddingVertical: 14, marginTop: 4,
    backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14,
  },
  exportCancelText: { color: COLORS.muted, fontSize: 15, fontWeight: '600' },

  // Chart card — glassmorphism
  chartCard: {
    backgroundColor: 'rgba(0,0,0,0.40)',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 14,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  chartCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  chartCardTitle: { color: COLORS.white, fontSize: 16, fontWeight: '700' },
  periodPill: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  periodPillText: { color: COLORS.white, fontSize: 12, fontWeight: '600' },

  legend: { flexDirection: 'row', gap: 20, marginTop: 12, paddingHorizontal: 4 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 12 },

  // Stats row
  statsRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  statCard: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 16,
    padding: 14, alignItems: 'center',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', gap: 4,
  },
  statCardIcon: { fontSize: 20 },
  statCardValue: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
  statCardLabel: { color: COLORS.muted, fontSize: 10, fontWeight: '600', textAlign: 'center' },

  // Section
  section: { marginBottom: 22 },
  sectionHeader: {
    flexDirection: 'row', justifyContent: 'space-between',
    alignItems: 'center', marginBottom: 12,
  },
  sectionTitle: { color: COLORS.white, fontSize: 18, fontWeight: '700' },
  viewAll: { color: COLORS.gold, fontSize: 13, fontWeight: '600' },

  // Transaction list
  txList: {
    backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 20,
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.10)', overflow: 'hidden',
  },
  txRow: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 16, paddingVertical: 14,
    gap: 12, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)',
  },
  txRowLast: { borderBottomWidth: 0 },
  txAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: COLORS.gold + '20',
    borderWidth: 1, borderColor: COLORS.gold + '44',
    alignItems: 'center', justifyContent: 'center', flexShrink: 0,
  },
  txAvatarText: { color: COLORS.gold, fontSize: 14, fontWeight: '800' },
  txInfo: { flex: 1, minWidth: 0 },
  txName: { color: COLORS.white, fontSize: 14, fontWeight: '700', marginBottom: 3 },
  txDate: { color: COLORS.muted, fontSize: 11 },
  txAmount: { color: COLORS.green, fontSize: 14, fontWeight: '800', flexShrink: 0 },
  txRight: { alignItems: 'flex-end', gap: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },

  emptyTx: { paddingVertical: 20 },
  emptyTxText: { color: COLORS.muted, fontSize: 13, textAlign: 'center' },
  mixedCurrencyNote: { color: COLORS.muted, fontSize: 10, textAlign: 'center', marginBottom: 14, marginTop: -6 },
});
