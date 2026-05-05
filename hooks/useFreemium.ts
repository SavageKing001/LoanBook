import { useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { getCurrentUser } from './useCurrentUser';
import { usePro } from '../contexts/ProContext';
import { activatePro } from '../utils/proUtils';

export const FREE_LOAN_LIMIT = 5;

export function useFreemium() {
  const [loanCount, setLoanCount] = useState(0);
  const { isPro, refreshProStatus } = usePro();

  const refresh = useCallback(async () => {
    try {
      const user = await getCurrentUser();
      if (!user) { setLoanCount(0); return; }

      const { count } = await supabase
        .from('loans')
        .select('*', { count: 'exact', head: true })
        .eq('user_id', user.id)
        .eq('status', 'active');

      setLoanCount(count || 0);
    } catch (e) {
      console.error('useFreemium refresh error:', e);
    }
  }, []);

  const upgradeToPro = useCallback(async () => {
    const user = await getCurrentUser();
    if (!user) return;
    await activatePro(user.id);
    await refreshProStatus();
  }, [refreshProStatus]);

  const canAddLoan = isPro || loanCount < FREE_LOAN_LIMIT;
  const loansRemaining = Math.max(FREE_LOAN_LIMIT - loanCount, 0);
  const isAtLimit = !isPro && loanCount >= FREE_LOAN_LIMIT;

  return { loanCount, isPro, canAddLoan, loansRemaining, isAtLimit, upgradeToPro, refresh };
}
