import React, { useState, useCallback, useMemo } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import TabScreenWrapper from '../components/TabScreenWrapper';
import { useTheme } from '../contexts/ThemeContext';

const WEEK_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

function toDateStr(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function todayStr(): string {
  const t = new Date();
  return toDateStr(t.getFullYear(), t.getMonth(), t.getDate());
}

interface DayData {
  installments: any[];
  payments: any[];
}

type DayMap = Record<string, DayData>;

function formatFullDate(dateStr: string): string {
  const d = new Date(dateStr + 'T00:00:00');
  return d.toLocaleDateString('en-GB', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });
}

function loanTypeIcon(loanType: string): string {
  if (loanType === 'rental') return '🏠';
  if (loanType === 'business') return '💼';
  return '💵';
}

function statusColor(status: string): string {
  if (status === 'overdue') return '#EF4444';
  if (status === 'paid') return '#22C55E';
  if (status === 'partial') return '#EAB308';
  return '#D4A843';
}

function statusBg(status: string): string {
  if (status === 'overdue') return '#1C0000';
  if (status === 'paid') return '#052E16';
  if (status === 'partial') return '#1C1400';
  return '#1A1200';
}

export default function CalendarScreen({ navigation }: any) {
  const { theme: T } = useTheme();

  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [dayMap, setDayMap] = useState<DayMap>({});

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const firstDayOfWeek = new Date(year, month, 1).getDay();

  const monthStartStr = toDateStr(year, month, 1);
  const monthEndStr = toDateStr(year, month, daysInMonth);

  const load = useCallback(async () => {
    const user = await getCurrentUser();
    if (!user) return;

    const [{ data: schedData }, { data: payData }] = await Promise.all([
      supabase
        .from('payment_schedule')
        .select('*')
        .eq('user_id', user.id)
        .gte('due_date', monthStartStr)
        .lte('due_date', monthEndStr),
      supabase
        .from('payments')
        .select('payment_date, amount, loan_id')
        .eq('user_id', user.id)
        .gte('payment_date', monthStartStr)
        .lte('payment_date', monthEndStr),
    ]);

    const loanIds = [...new Set((schedData || []).map((s: any) => s.loan_id).filter(Boolean))];
    const { data: loanData } = loanIds.length > 0
      ? await supabase.from('loans').select('*').in('id', loanIds)
      : { data: [] as any[] };

    const loanMap: Record<string, any> = Object.fromEntries(
      (loanData || []).map((l: any) => [l.id, l])
    );

    const map: DayMap = {};
    for (const inst of schedData || []) {
      const key = inst.due_date as string;
      if (!map[key]) map[key] = { installments: [], payments: [] };
      map[key].installments.push({ ...inst, loan: loanMap[inst.loan_id] });
    }
    for (const pay of payData || []) {
      const key = (pay.payment_date as string)?.split('T')[0];
      if (!key) continue;
      if (!map[key]) map[key] = { installments: [], payments: [] };
      map[key].payments.push(pay);
    }

    setDayMap(map);
  }, [monthStartStr, monthEndStr]);

  useFocusEffect(useCallback(() => { load(); }, [load]));

  const goToPrev = () => {
    const nm = month === 0 ? 11 : month - 1;
    const ny = month === 0 ? year - 1 : year;
    setMonth(nm); setYear(ny);
    setSelectedDate(toDateStr(ny, nm, 1));
  };
  const goToNext = () => {
    const nm = month === 11 ? 0 : month + 1;
    const ny = month === 11 ? year + 1 : year;
    setMonth(nm); setYear(ny);
    setSelectedDate(toDateStr(ny, nm, 1));
  };

  const stats = useMemo(() => {
    let due = 0, overdue = 0, collected = 0;
    for (const day of Object.values(dayMap)) {
      for (const inst of day.installments) {
        if (inst.status === 'overdue') overdue++;
        else if (inst.status === 'pending' || inst.status === 'partial') due++;
        else if (inst.status === 'paid') collected++;
      }
    }
    return { due, overdue, collected };
  }, [dayMap]);

  // Build grid rows
  const cells: (number | null)[] = [
    ...Array(firstDayOfWeek).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);
  const rows: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) rows.push(cells.slice(i, i + 7));

  const today = todayStr();
  const selectedData = dayMap[selectedDate];

  return (
    <SafeAreaView style={[s.safe, { backgroundColor: 'transparent' }]}>
      <TabScreenWrapper>
        <ScrollView
          style={s.scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.content}
        >
          {/* ── Header ──────────────────────────────────────────────────── */}
          <View style={s.header}>
            <TouchableOpacity
              style={[s.navBtn, { backgroundColor: T.iconBtnBg, borderColor: T.cardBorder }]}
              onPress={goToPrev}
              activeOpacity={0.7}
            >
              <Text style={[s.navArrow, { color: T.text }]}>‹</Text>
            </TouchableOpacity>
            <Text style={[s.monthTitle, { color: T.text }]}>
              {MONTH_NAMES[month]} {year}
            </Text>
            <TouchableOpacity
              style={[s.navBtn, { backgroundColor: T.iconBtnBg, borderColor: T.cardBorder }]}
              onPress={goToNext}
              activeOpacity={0.7}
            >
              <Text style={[s.navArrow, { color: T.text }]}>›</Text>
            </TouchableOpacity>
          </View>

          {/* ── Month summary ────────────────────────────────────────────── */}
          <View style={s.summaryRow}>
            <View style={[s.chip, { backgroundColor: '#1A1200', borderColor: '#D4A84340' }]}>
              <Text style={[s.chipNum, { color: '#D4A843' }]}>{stats.due}</Text>
              <Text style={[s.chipLabel, { color: '#D4A843' }]}>due</Text>
            </View>
            <View style={[s.chip, { backgroundColor: '#1C0000', borderColor: '#EF444440' }]}>
              <Text style={[s.chipNum, { color: '#EF4444' }]}>{stats.overdue}</Text>
              <Text style={[s.chipLabel, { color: '#EF4444' }]}>overdue</Text>
            </View>
            <View style={[s.chip, { backgroundColor: '#052E16', borderColor: '#22C55E40' }]}>
              <Text style={[s.chipNum, { color: '#22C55E' }]}>{stats.collected}</Text>
              <Text style={[s.chipLabel, { color: '#22C55E' }]}>collected</Text>
            </View>
          </View>

          {/* ── Calendar grid ────────────────────────────────────────────── */}
          <View style={[s.grid, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
            {/* Weekday headers */}
            <View style={s.weekRow}>
              {WEEK_DAYS.map(d => (
                <Text key={d} style={[s.weekLabel, { color: T.textMuted }]}>{d}</Text>
              ))}
            </View>

            {/* Day rows */}
            {rows.map((row, ri) => (
              <View key={ri} style={s.weekRow}>
                {row.map((day, ci) => {
                  if (!day) return <View key={ci} style={s.cell} />;
                  const ds = toDateStr(year, month, day);
                  const isToday    = ds === today;
                  const isSelected = ds === selectedDate;
                  const info = dayMap[ds];
                  const hasDue     = info?.installments.some(i => i.status === 'pending' || i.status === 'partial');
                  const hasOverdue = info?.installments.some(i => i.status === 'overdue');
                  const hasPaid    = info?.payments.length > 0 || info?.installments.some(i => i.status === 'paid');

                  return (
                    <TouchableOpacity
                      key={ci}
                      style={s.cell}
                      onPress={() => setSelectedDate(ds)}
                      activeOpacity={0.7}
                    >
                      <View style={[
                        s.dayCircle,
                        isToday    && s.dayCircleToday,
                        isSelected && !isToday && s.dayCircleSelected,
                      ]}>
                        <Text style={[
                          s.dayNum,
                          { color: T.textMuted },
                          isToday    && s.dayNumToday,
                          isSelected && !isToday && { color: '#D4A843' },
                        ]}>
                          {day}
                        </Text>
                      </View>
                      {(hasDue || hasOverdue || hasPaid) && (
                        <View style={s.dotRow}>
                          {hasOverdue && <View style={[s.dot, { backgroundColor: '#EF4444' }]} />}
                          {hasDue     && <View style={[s.dot, { backgroundColor: '#D4A843' }]} />}
                          {hasPaid    && <View style={[s.dot, { backgroundColor: '#22C55E' }]} />}
                        </View>
                      )}
                    </TouchableOpacity>
                  );
                })}
              </View>
            ))}
          </View>

          {/* ── Day legend ───────────────────────────────────────────────── */}
          <View style={s.legend}>
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#EF4444' }]} />
              <Text style={[s.legendText, { color: T.textMuted }]}>Overdue</Text>
            </View>
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#D4A843' }]} />
              <Text style={[s.legendText, { color: T.textMuted }]}>Due</Text>
            </View>
            <View style={s.legendItem}>
              <View style={[s.dot, { backgroundColor: '#22C55E' }]} />
              <Text style={[s.legendText, { color: T.textMuted }]}>Paid</Text>
            </View>
          </View>

          {/* ── Day detail panel ─────────────────────────────────────────── */}
          <View style={[s.panel, { backgroundColor: T.card, borderColor: T.cardBorder }]}>
            <Text style={[s.panelTitle, { color: T.text }]}>{formatFullDate(selectedDate)}</Text>

            {!selectedData || (selectedData.installments.length === 0 && selectedData.payments.length === 0) ? (
              <Text style={[s.emptyText, { color: T.textMuted }]}>No payments on this date</Text>
            ) : (
              selectedData.installments.map((inst, i) => {
                const loan = inst.loan;
                if (!loan) return null;
                const sc = statusColor(inst.status);
                const sb = statusBg(inst.status);
                const isLast = i === selectedData.installments.length - 1;
                return (
                  <TouchableOpacity
                    key={inst.id ?? i}
                    style={[
                      s.instRow,
                      { borderBottomColor: T.divider },
                      isLast && { borderBottomWidth: 0 },
                    ]}
                    onPress={() => navigation.navigate('LoanDetail', { loan })}
                    activeOpacity={0.7}
                  >
                    <View style={s.instLeft}>
                      <Text style={[s.instName, { color: T.text }]} numberOfLines={1}>
                        {loan.borrower_name}
                      </Text>
                      <View style={s.instMeta}>
                        <View style={[s.typeChip, { backgroundColor: T.iconBtnBg }]}>
                          <Text style={[s.typeText, { color: T.textMuted }]}>
                            {loanTypeIcon(loan.loan_type)} {loan.loan_type}
                          </Text>
                        </View>
                        <Text style={[s.instLabel, { color: T.textMuted }]}>
                          Instalment #{inst.installment_number}
                        </Text>
                      </View>
                    </View>
                    <View style={s.instRight}>
                      <Text style={[s.instAmt, { color: T.text }]}>
                        ₹{Number(inst.expected_amount).toLocaleString()}
                      </Text>
                      <View style={[s.badge, { backgroundColor: sb }]}>
                        <Text style={[s.badgeText, { color: sc }]}>{inst.status}</Text>
                      </View>
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </View>

          <View style={{ height: 24 }} />
        </ScrollView>
      </TabScreenWrapper>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe:    { flex: 1, backgroundColor: 'transparent' },
  scroll:  { flex: 1, backgroundColor: 'transparent' },
  content: { paddingBottom: 20 },

  // Header
  header:     { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 14, paddingBottom: 16 },
  navBtn:     { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  navArrow:   { fontSize: 24, fontWeight: '700', lineHeight: 28 },
  monthTitle: { fontSize: 22, fontWeight: '800', letterSpacing: -0.3 },

  // Summary chips
  summaryRow:  { flexDirection: 'row', gap: 10, paddingHorizontal: 20, marginBottom: 16 },
  chip:        { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 12, alignItems: 'center', gap: 2 },
  chipNum:     { fontSize: 22, fontWeight: '800' },
  chipLabel:   { fontSize: 11, fontWeight: '600' },

  // Calendar grid
  grid:        { marginHorizontal: 20, borderRadius: 16, borderWidth: 1, overflow: 'hidden', marginBottom: 12 },
  weekRow:     { flexDirection: 'row' },
  weekLabel:   { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', paddingVertical: 10 },
  cell:        { flex: 1, alignItems: 'center', paddingVertical: 6, minHeight: 58 },
  dayCircle:   { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  dayCircleToday:    { backgroundColor: '#D4A843' },
  dayCircleSelected: { backgroundColor: 'rgba(212,168,67,0.15)', borderWidth: 1.5, borderColor: '#D4A843' },
  dayNum:      { fontSize: 13, fontWeight: '600' },
  dayNumToday: { color: '#000', fontWeight: '800' },
  dotRow:      { flexDirection: 'row', gap: 2, marginTop: 3 },
  dot:         { width: 5, height: 5, borderRadius: 3 },

  // Legend
  legend:      { flexDirection: 'row', justifyContent: 'center', gap: 20, paddingVertical: 10, marginBottom: 8 },
  legendItem:  { flexDirection: 'row', alignItems: 'center', gap: 5 },
  legendText:  { fontSize: 11 },

  // Day detail panel
  panel:      { marginHorizontal: 20, borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  panelTitle: { fontSize: 14, fontWeight: '700', paddingHorizontal: 16, paddingVertical: 14, borderBottomWidth: 0 },
  emptyText:  { fontSize: 13, textAlign: 'center', paddingVertical: 28 },
  instRow:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 14, gap: 12, borderBottomWidth: 1 },
  instLeft:   { flex: 1, minWidth: 0 },
  instName:   { fontSize: 15, fontWeight: '700', marginBottom: 5 },
  instMeta:   { flexDirection: 'row', alignItems: 'center', gap: 8 },
  typeChip:   { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  typeText:   { fontSize: 11, fontWeight: '600' },
  instLabel:  { fontSize: 11 },
  instRight:  { alignItems: 'flex-end', gap: 5, flexShrink: 0 },
  instAmt:    { fontSize: 15, fontWeight: '700' },
  badge:      { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeText:  { fontSize: 11, fontWeight: '700' },
});
