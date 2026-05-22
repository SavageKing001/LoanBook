import React, { useState, useCallback } from 'react';
import {
  StyleSheet, Text, View, ScrollView, TouchableOpacity,
  TextInput, Modal, ActivityIndicator, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { COLORS } from '../constants/colors';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from '../hooks/useCurrentUser';
import { useTheme } from '../contexts/ThemeContext';
import { formatAmount } from '../utils/currencyUtils';
import { GradientBackground } from '../components/TabScreenWrapper';

// ── Helpers ────────────────────────────────────────────────────────────────

function initials(name: string) {
  return name.split(' ').map((n: string) => n[0]).join('').toUpperCase().slice(0, 2);
}

function statusColor(status: string) {
  if (status === 'active')  return COLORS.green;
  if (status === 'overdue') return COLORS.red;
  if (status === 'closed')  return COLORS.muted;
  return COLORS.muted;
}

function statusLabel(status: string) {
  if (status === 'active')  return 'Active';
  if (status === 'overdue') return 'Overdue';
  if (status === 'closed')  return 'Closed';
  return status;
}

// ── Star Rating Row ────────────────────────────────────────────────────────

function StarRow({ rating, onRate }: { rating: number; onRate: (r: number) => void }) {
  return (
    <View style={starStyles.row}>
      {[1, 2, 3, 4, 5].map(i => (
        <TouchableOpacity key={i} onPress={() => onRate(i)} activeOpacity={0.7} hitSlop={{ top: 8, bottom: 8, left: 6, right: 6 }}>
          <Text style={[starStyles.star, { color: i <= rating ? COLORS.gold : COLORS.muted }]}>★</Text>
        </TouchableOpacity>
      ))}
    </View>
  );
}

const starStyles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 4 },
  star: { fontSize: 26 },
});

// ── Main Screen ────────────────────────────────────────────────────────────

export default function BorrowerDetailScreen({ route, navigation }: any) {
  const { borrowerId } = route.params as { borrowerId: string };
  const { theme: T, isDark } = useTheme();

  const [borrower, setBorrower] = useState<any>(null);
  const [loans, setLoans] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Editable fields (local state, synced to DB)
  const [rating, setRating] = useState(3);
  const [isBlacklisted, setIsBlacklisted] = useState(false);
  const [blacklistReason, setBlacklistReason] = useState('');
  const [notes, setNotes] = useState('');

  // Modal state
  const [showBlacklistModal, setShowBlacklistModal] = useState(false);
  const [blacklistInput, setBlacklistInput] = useState('');
  const [showRemoveModal, setShowRemoveModal] = useState(false);
  const [saving, setSaving] = useState(false);

  // Stats
  const [totalBorrowed, setTotalBorrowed] = useState(0);
  const [totalOutstanding, setTotalOutstanding] = useState(0);
  const [totalCollected, setTotalCollected] = useState(0);

  useFocusEffect(useCallback(() => {
    const load = async () => {
      setLoading(true);
      try {
        const user = await getCurrentUser();
        if (!user) { setLoading(false); return; }

        const [{ data: b }, { data: ls }, { data: pays }] = await Promise.all([
          supabase.from('borrowers').select('*').eq('id', borrowerId).single(),
          supabase.from('loans').select('*').eq('borrower_id', borrowerId).eq('user_id', user.id).order('created_at', { ascending: false }),
          supabase.from('payments').select('*').eq('user_id', user.id),
        ]);

        if (b) {
          setBorrower(b);
          setRating(b.rating ?? 3);
          setIsBlacklisted(b.is_blacklisted ?? false);
          setBlacklistReason(b.blacklist_reason ?? '');
          setNotes(b.notes ?? '');
        }

        const loanList = ls || [];
        setLoans(loanList);

        const payList = pays || [];
        let borrowed = 0, outstanding = 0, collected = 0;
        for (const loan of loanList) {
          if (loan.status !== 'closed') borrowed += loan.principal;
          const loanPayments = payList.filter((p: any) => p.loan_id === loan.id);
          const paid = loanPayments.reduce((s: number, p: any) => s + p.amount, 0);
          collected += paid;
          if (loan.status !== 'closed') outstanding += Math.max(0, loan.principal - paid);
        }
        setTotalBorrowed(borrowed);
        setTotalCollected(collected);
        setTotalOutstanding(outstanding);
      } catch (e) {
        console.error('[BorrowerDetail] load error', e);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [borrowerId]));

  // ── Save rating instantly ──────────────────────────────────────────────
  const handleRate = async (r: number) => {
    setRating(r);
    await supabase.from('borrowers').update({ rating: r }).eq('id', borrowerId);
  };

  // ── Blacklist ──────────────────────────────────────────────────────────
  const confirmBlacklist = async () => {
    if (!blacklistInput.trim()) return;
    setSaving(true);
    try {
      await supabase.from('borrowers').update({
        is_blacklisted: true,
        blacklist_reason: blacklistInput.trim(),
      }).eq('id', borrowerId);
      setIsBlacklisted(true);
      setBlacklistReason(blacklistInput.trim());
      setShowBlacklistModal(false);
      setBlacklistInput('');
    } finally {
      setSaving(false);
    }
  };

  const confirmRemoveBlacklist = async () => {
    setSaving(true);
    try {
      await supabase.from('borrowers').update({
        is_blacklisted: false,
        blacklist_reason: null,
      }).eq('id', borrowerId);
      setIsBlacklisted(false);
      setBlacklistReason('');
      setShowRemoveModal(false);
    } finally {
      setSaving(false);
    }
  };

  // ── Notes save on blur ─────────────────────────────────────────────────
  const handleNotesSave = async () => {
    await supabase.from('borrowers').update({ notes: notes.trim() || null }).eq('id', borrowerId);
  };

  if (loading) {
    return (
      <View style={[s.root, { backgroundColor: isDark ? '#000' : '#E8F5EA' }]}>
        <GradientBackground intense />
        <SafeAreaView style={s.safe}>
          <TouchableOpacity style={[s.backBtn, { backgroundColor: T.card, borderColor: T.cardBorder }]} onPress={() => navigation.goBack()}>
            <Text style={[s.backArrow, { color: T.text }]}>←</Text>
          </TouchableOpacity>
          <View style={s.center}>
            <ActivityIndicator color={COLORS.gold} size="large" />
          </View>
        </SafeAreaView>
      </View>
    );
  }

  if (!borrower) {
    return (
      <View style={[s.root, { backgroundColor: isDark ? '#000' : '#E8F5EA' }]}>
        <GradientBackground intense />
        <SafeAreaView style={s.safe}>
          <TouchableOpacity style={[s.backBtn, { backgroundColor: T.card, borderColor: T.cardBorder }]} onPress={() => navigation.goBack()}>
            <Text style={[s.backArrow, { color: T.text }]}>←</Text>
          </TouchableOpacity>
          <View style={s.center}>
            <Text style={{ color: T.textMuted, fontSize: 16 }}>Borrower not found</Text>
          </View>
        </SafeAreaView>
      </View>
    );
  }

  const displayName = borrower.name || 'Unknown';

  return (
    <View style={[s.root, { backgroundColor: isDark ? '#000' : '#E8F5EA' }]}>
      <GradientBackground intense />

      {/* ── Blacklist Modal ── */}
      <Modal visible={showBlacklistModal} transparent animationType="fade">
        <KeyboardAvoidingView style={s.modalOverlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <View style={s.modalBox}>
            <Text style={s.modalIcon}>🚫</Text>
            <Text style={s.modalTitle}>Blacklist this borrower?</Text>
            <Text style={s.modalSubtitle}>
              This will flag {displayName} across your loans. Enter a reason:
            </Text>
            <TextInput
              style={s.modalInput}
              placeholder="Reason for blacklisting..."
              placeholderTextColor={COLORS.muted}
              value={blacklistInput}
              onChangeText={setBlacklistInput}
              multiline
              numberOfLines={3}
              autoFocus
            />
            <View style={s.modalBtns}>
              <TouchableOpacity style={s.modalCancelBtn} onPress={() => { setShowBlacklistModal(false); setBlacklistInput(''); }}>
                <Text style={s.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalConfirmBtn, { backgroundColor: COLORS.red, opacity: blacklistInput.trim() ? 1 : 0.4 }]}
                onPress={confirmBlacklist}
                disabled={!blacklistInput.trim() || saving}
              >
                {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.modalConfirmText}>Blacklist</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* ── Remove Blacklist Modal ── */}
      <Modal visible={showRemoveModal} transparent animationType="fade">
        <View style={s.modalOverlay}>
          <View style={s.modalBox}>
            <Text style={s.modalIcon}>✅</Text>
            <Text style={s.modalTitle}>Remove from blacklist?</Text>
            <Text style={s.modalSubtitle}>
              {displayName} will no longer be flagged as blacklisted.
            </Text>
            <View style={s.modalBtns}>
              <TouchableOpacity style={s.modalCancelBtn} onPress={() => setShowRemoveModal(false)}>
                <Text style={s.modalCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[s.modalConfirmBtn, { backgroundColor: COLORS.green }]}
                onPress={confirmRemoveBlacklist}
                disabled={saving}
              >
                {saving ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.modalConfirmText}>Remove</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <SafeAreaView style={s.safe}>
        {/* ── Header ── */}
        <View style={[s.header, { borderBottomColor: T.cardBorder }]}>
          <TouchableOpacity style={[s.backBtn, { backgroundColor: T.card, borderColor: T.cardBorder }]} onPress={() => navigation.goBack()}>
            <Text style={[s.backArrow, { color: T.text }]}>←</Text>
          </TouchableOpacity>
          <Text style={[s.headerTitle, { color: T.text }]} numberOfLines={1}>{displayName}</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* ── Avatar + Name ── */}
          <View style={s.avatarSection}>
            <View style={[s.avatarCircle, { backgroundColor: COLORS.gold + '22', borderColor: COLORS.gold + '55' }]}>
              <Text style={s.avatarText}>{initials(displayName)}</Text>
            </View>
            <View style={s.avatarMeta}>
              <View style={s.nameRow}>
                <Text style={[s.nameText, { color: T.text }]}>{displayName}</Text>
                {isBlacklisted && (
                  <View style={s.blacklistedBadge}>
                    <Text style={s.blacklistedBadgeText}>🚫 Blacklisted</Text>
                  </View>
                )}
              </View>
              {borrower.phone ? (
                <Text style={[s.phoneText, { color: T.textMuted }]}>{borrower.phone}</Text>
              ) : null}
            </View>
          </View>

          {/* ── Stats Row ── */}
          <View style={[s.statsCard, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <View style={s.statItem}>
              <Text style={[s.statValue, { color: T.text }]}>{loans.length}</Text>
              <Text style={[s.statLabel, { color: T.textMuted }]}>Total Loans</Text>
            </View>
            <View style={[s.statDivider, { backgroundColor: T.divider }]} />
            <View style={s.statItem}>
              <Text style={[s.statValue, { color: COLORS.gold }]}>{formatAmount(totalBorrowed)}</Text>
              <Text style={[s.statLabel, { color: T.textMuted }]}>Borrowed</Text>
            </View>
            <View style={[s.statDivider, { backgroundColor: T.divider }]} />
            <View style={s.statItem}>
              <Text style={[s.statValue, { color: COLORS.red }]}>{formatAmount(totalOutstanding)}</Text>
              <Text style={[s.statLabel, { color: T.textMuted }]}>Outstanding</Text>
            </View>
          </View>

          {/* ── Credit Rating ── */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>CREDIT RATING</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <View style={s.ratingRow}>
              <View>
                <Text style={[s.ratingTitle, { color: T.text }]}>Trustworthiness</Text>
                <Text style={[s.ratingSubtitle, { color: T.textMuted }]}>
                  {rating === 5 ? 'Excellent' : rating === 4 ? 'Good' : rating === 3 ? 'Average' : rating === 2 ? 'Poor' : 'Very Poor'}
                </Text>
              </View>
              <StarRow rating={rating} onRate={handleRate} />
            </View>
          </View>

          {/* ── Blacklist Section ── */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>BLACKLIST</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            {isBlacklisted ? (
              <View style={s.blacklistActive}>
                <View style={s.blacklistReasonBox}>
                  <Text style={[s.blacklistReasonLabel, { color: T.textMuted }]}>Reason</Text>
                  <Text style={[s.blacklistReasonText, { color: COLORS.red }]}>{blacklistReason || 'No reason provided'}</Text>
                </View>
                <TouchableOpacity
                  style={[s.removeBlacklistBtn, { borderColor: COLORS.green + '60' }]}
                  onPress={() => setShowRemoveModal(true)}
                  activeOpacity={0.7}
                >
                  <Text style={[s.removeBlacklistText, { color: COLORS.green }]}>✓ Remove from Blacklist</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <TouchableOpacity
                style={s.blacklistBtn}
                onPress={() => setShowBlacklistModal(true)}
                activeOpacity={0.7}
              >
                <Text style={s.blacklistBtnIcon}>🚫</Text>
                <Text style={s.blacklistBtnText}>Blacklist this Borrower</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* ── Notes ── */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>NOTES</Text>
          <View style={[s.card, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
            <TextInput
              style={[s.notesInput, { color: T.text }]}
              placeholder="Add a note about this borrower..."
              placeholderTextColor={T.textMuted}
              value={notes}
              onChangeText={setNotes}
              onBlur={handleNotesSave}
              multiline
              numberOfLines={4}
              textAlignVertical="top"
            />
          </View>

          {/* ── Loan History ── */}
          <Text style={[s.sectionLabel, { color: T.textMuted }]}>LOAN HISTORY</Text>
          {loans.length === 0 ? (
            <View style={[s.emptyCard, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
              <Text style={s.emptyIcon}>📋</Text>
              <Text style={[s.emptyText, { color: T.textMuted }]}>No loans found for this borrower</Text>
            </View>
          ) : (
            <View style={[s.loanList, { backgroundColor: 'rgba(0,0,0,0.35)', borderColor: 'rgba(255,255,255,0.09)' }]}>
              {loans.map((loan, i) => {
                const isLast = i === loans.length - 1;
                const sc = statusColor(loan.status);
                const sl = statusLabel(loan.status);
                const loanTypeName = loan.loan_type === 'rental' ? '🏠 Rental' : loan.loan_type === 'business' ? '💼 Business' : '💵 Personal';
                return (
                  <TouchableOpacity
                    key={loan.id}
                    style={[s.loanRow, !isLast && { borderBottomWidth: 1, borderBottomColor: T.divider }]}
                    onPress={() => navigation.navigate('LoanDetail', { loan })}
                    activeOpacity={0.7}
                  >
                    <View style={s.loanRowLeft}>
                      <Text style={[s.loanRowType, { color: T.textMuted }]}>{loanTypeName}</Text>
                      <Text style={[s.loanRowAmount, { color: T.text }]}>
                        {formatAmount(loan.principal, loan.currency || 'INR')}
                      </Text>
                      <Text style={[s.loanRowDate, { color: T.textMuted }]}>
                        Started {loan.start_date ? new Date(loan.start_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—'}
                      </Text>
                    </View>
                    <View style={[s.statusChip, { backgroundColor: sc + '18', borderColor: sc + '44' }]}>
                      <Text style={[s.statusChipText, { color: sc }]}>{sl}</Text>
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}

          <View style={{ height: 40 }} />
        </ScrollView>
      </SafeAreaView>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1 },
  safe: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: 16, paddingBottom: 20 },

  // Header
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  backBtn: { width: 36, height: 36, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 18 },
  headerTitle: { fontSize: 18, fontWeight: '700', flex: 1, textAlign: 'center', marginHorizontal: 8 },

  // Avatar
  avatarSection: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 24 },
  avatarCircle: {
    width: 72, height: 72, borderRadius: 36,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, flexShrink: 0,
  },
  avatarText: { fontSize: 26, fontWeight: '800', color: COLORS.gold },
  avatarMeta: { flex: 1 },
  nameRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8, marginBottom: 4 },
  nameText: { fontSize: 20, fontWeight: '800' },
  phoneText: { fontSize: 13 },

  // Blacklisted badge (inline)
  blacklistedBadge: {
    backgroundColor: COLORS.red + '22',
    borderWidth: 1,
    borderColor: COLORS.red + '55',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  blacklistedBadgeText: { color: COLORS.red, fontSize: 11, fontWeight: '700' },

  // Stats
  statsCard: {
    flexDirection: 'row', alignItems: 'center',
    borderRadius: 18, padding: 20,
    marginBottom: 24, borderWidth: 1,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '800', marginBottom: 4 },
  statLabel: { fontSize: 10, fontWeight: '600' },
  statDivider: { width: 1, height: 36 },

  sectionLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 1, marginBottom: 8, marginTop: 4 },
  card: { borderRadius: 14, borderWidth: 1, overflow: 'hidden', marginBottom: 20 },

  // Rating
  ratingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16 },
  ratingTitle: { fontSize: 15, fontWeight: '700', marginBottom: 2 },
  ratingSubtitle: { fontSize: 12 },

  // Blacklist card
  blacklistBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    padding: 16,
  },
  blacklistBtnIcon: { fontSize: 20 },
  blacklistBtnText: { fontSize: 15, fontWeight: '700', color: COLORS.red },
  blacklistActive: { padding: 16, gap: 14 },
  blacklistReasonBox: { gap: 4 },
  blacklistReasonLabel: { fontSize: 11, fontWeight: '600', letterSpacing: 0.5 },
  blacklistReasonText: { fontSize: 14, lineHeight: 20 },
  removeBlacklistBtn: {
    borderWidth: 1, borderRadius: 10,
    paddingVertical: 12, alignItems: 'center',
  },
  removeBlacklistText: { fontSize: 14, fontWeight: '700' },

  // Notes
  notesInput: {
    fontSize: 14, padding: 16, minHeight: 100,
  },

  // Loan list
  loanList: { borderRadius: 14, borderWidth: 1, overflow: 'hidden', marginBottom: 20 },
  loanRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 14, gap: 12 },
  loanRowLeft: { flex: 1 },
  loanRowType: { fontSize: 11, fontWeight: '600', marginBottom: 3 },
  loanRowAmount: { fontSize: 17, fontWeight: '800', marginBottom: 2 },
  loanRowDate: { fontSize: 11 },
  statusChip: {
    paddingHorizontal: 10, paddingVertical: 5,
    borderRadius: 8, borderWidth: 1,
  },
  statusChipText: { fontSize: 11, fontWeight: '700' },

  // Empty
  emptyCard: {
    borderRadius: 14, borderWidth: 1,
    alignItems: 'center', padding: 32, gap: 10,
    marginBottom: 20,
  },
  emptyIcon: { fontSize: 36 },
  emptyText: { fontSize: 14 },

  // Modals
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.85)',
    justifyContent: 'center', alignItems: 'center', padding: 24,
  },
  modalBox: {
    backgroundColor: '#0D0D0D', borderRadius: 24,
    padding: 28, width: '100%',
    borderWidth: 1, borderColor: '#2A2A2A',
    alignItems: 'center',
  },
  modalIcon: { fontSize: 36, marginBottom: 10 },
  modalTitle: { fontSize: 20, fontWeight: '800', color: COLORS.white, marginBottom: 8, textAlign: 'center' },
  modalSubtitle: { fontSize: 13, color: COLORS.muted, textAlign: 'center', lineHeight: 20, marginBottom: 16 },
  modalInput: {
    width: '100%', backgroundColor: '#1A1A1A',
    borderWidth: 1, borderColor: '#333',
    borderRadius: 12, padding: 14,
    color: COLORS.white, fontSize: 14,
    minHeight: 80, textAlignVertical: 'top',
    marginBottom: 20,
  },
  modalBtns: { flexDirection: 'row', gap: 12, width: '100%' },
  modalCancelBtn: {
    flex: 1, borderWidth: 1, borderColor: '#333',
    borderRadius: 12, paddingVertical: 14, alignItems: 'center',
  },
  modalCancelText: { color: COLORS.muted, fontSize: 15, fontWeight: '600' },
  modalConfirmBtn: {
    flex: 1, borderRadius: 12,
    paddingVertical: 14, alignItems: 'center',
  },
  modalConfirmText: { color: '#fff', fontSize: 15, fontWeight: '800' },
});
