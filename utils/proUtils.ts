import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';

const TTL_MS = 60 * 60 * 1000; // 1 hour cache

function cacheKey(userId: string) { return `pro_cache:${userId}`; }
function cacheTimeKey(userId: string) { return `pro_cache_time:${userId}`; }

export async function checkProStatus(userId: string): Promise<boolean> {
  try {
    // Serve from cache if fresh
    const [cached, cachedTime] = await Promise.all([
      AsyncStorage.getItem(cacheKey(userId)),
      AsyncStorage.getItem(cacheTimeKey(userId)),
    ]);
    if (cached !== null && cachedTime !== null) {
      if (Date.now() - Number(cachedTime) < TTL_MS) {
        return cached === 'true';
      }
    }

    // Fetch from Supabase
    const { data } = await supabase
      .from('subscriptions')
      .select('is_pro, expires_at')
      .eq('user_id', userId)
      .maybeSingle();

    let isPro = false;
    if (data?.is_pro) {
      isPro = !data.expires_at || new Date(data.expires_at) > new Date();
    }

    await writeCache(userId, isPro);
    return isPro;
  } catch {
    // Fall back to the per-user AsyncStorage key used historically
    const val = await AsyncStorage.getItem(`is_pro:${userId}`);
    return val === 'true';
  }
}

export async function activatePro(userId: string, razorpayPaymentId?: string): Promise<void> {
  const expiresAt = new Date();
  expiresAt.setFullYear(expiresAt.getFullYear() + 1);

  try {
    await supabase.from('subscriptions').upsert(
      {
        user_id: userId,
        is_pro: true,
        plan: 'pro',
        razorpay_payment_id: razorpayPaymentId ?? null,
        activated_at: new Date().toISOString(),
        expires_at: expiresAt.toISOString(),
      },
      { onConflict: 'user_id' }
    );
  } catch (e) {
    console.error('[proUtils] activatePro Supabase error:', e);
  }

  // Always write locally so the app works even if Supabase fails
  await writeCache(userId, true);
}

async function writeCache(userId: string, isPro: boolean): Promise<void> {
  await Promise.all([
    AsyncStorage.setItem(cacheKey(userId), String(isPro)),
    AsyncStorage.setItem(cacheTimeKey(userId), String(Date.now())),
    AsyncStorage.setItem(`is_pro:${userId}`, String(isPro)),
  ]);
}
