import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';
import { checkProStatus } from '../utils/proUtils';
import { getCurrentUser } from '../hooks/useCurrentUser';
import { supabase } from '../lib/supabase';

interface ProContextValue {
  isPro: boolean;
  refreshProStatus: () => Promise<void>;
}

const ProContext = createContext<ProContextValue>({
  isPro: false,
  refreshProStatus: async () => {},
});

export function ProProvider({ children }: { children: React.ReactNode }) {
  const [isPro, setIsPro] = useState(false);
  const mounted = useRef(true);

  const refreshProStatus = useCallback(async () => {
    try {
      const user = await getCurrentUser();
      if (!user) { if (mounted.current) setIsPro(false); return; }
      const pro = await checkProStatus(user.id);
      if (mounted.current) setIsPro(pro);
    } catch (e) {
      console.error('[ProContext] refreshProStatus error:', e);
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    refreshProStatus();

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        if (mounted.current) setIsPro(false);
      } else {
        refreshProStatus();
      }
    });

    return () => {
      mounted.current = false;
      sub.subscription.unsubscribe();
    };
  }, [refreshProStatus]);

  return (
    <ProContext.Provider value={{ isPro, refreshProStatus }}>
      {children}
    </ProContext.Provider>
  );
}

export function usePro() {
  return useContext(ProContext);
}
