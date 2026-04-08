import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

export interface CurrentUser {
  id: string;
  email: string;
  name: string;
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) return null;
  const user = data.user;
  const name =
    (typeof user.user_metadata?.full_name === 'string' && user.user_metadata.full_name) ||
    (typeof user.user_metadata?.name === 'string' && user.user_metadata.name) ||
    user.email ||
    'User';
  return { id: user.id, email: user.email ?? '', name };
}

export function useCurrentUser() {
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    getCurrentUser().then((u) => {
      if (!mounted) return;
      setUser(u);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      const u = session?.user;
      if (!mounted) return;
      if (!u) {
        setUser(null);
        setLoading(false);
        return;
      }
      const name =
        (typeof u.user_metadata?.full_name === 'string' && u.user_metadata.full_name) ||
        (typeof u.user_metadata?.name === 'string' && u.user_metadata.name) ||
        u.email ||
        'User';
      setUser({ id: u.id, email: u.email ?? '', name });
      setLoading(false);
    });
    return () => {
      mounted = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { user, loading };
}