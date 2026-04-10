import { useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from './useCurrentUser';

export const FREE_LOAN_LIMIT = 5;

export function useFreemium() {
  const [loanCount, setLoanCount] = useState(0);
  const [isPro, setIsPro] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const user = await getCurrentUser();
      const proKey = user ? `is_pro:${user.id}` : 'is_pro';
      const proVal = await AsyncStorage.getItem(proKey);
      const pro = proVal === 'true';
      setIsPro(pro);

      if (!user) { setLoanCount(0); return; }

      // ✅ Only count THIS user's loans — fixes the 4/5 bug for new accounts
      const { count } = await supabase
        .from('loans')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('status', 'active'); // only count active loans, not closed ones

      setLoanCount(count || 0);
    } catch (e) {
      console.error('useFreemium error:', e);
    }
  }, []);

  const canAddLoan = isPro || loanCount < FREE_LOAN_LIMIT;
  const loansRemaining = Math.max(FREE_LOAN_LIMIT - loanCount, 0);
  const isAtLimit = !isPro && loanCount >= FREE_LOAN_LIMIT;

  const upgradeToPro = async () => {
    const user = await getCurrentUser();
    const proKey = user ? `is_pro:${user.id}` : 'is_pro';
    await AsyncStorage.setItem(proKey, 'true');
    setIsPro(true);
  };

  return { loanCount, isPro, canAddLoan, loansRemaining, isAtLimit, upgradeToPro, refresh };
}