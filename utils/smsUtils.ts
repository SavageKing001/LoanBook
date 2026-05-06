import { supabase } from '../lib/supabase';

interface SMSParams {
  to: string;
  borrowerName: string;
  amount: string;
  dueDate: string;
  lenderName: string;
}

interface SMSResult {
  success: boolean;
  error?: string;
}

export async function sendSMSReminder(params: SMSParams): Promise<SMSResult> {
  try {
    const { data, error } = await supabase.functions.invoke('send-sms', {
      body: params,
    });
    if (error) return { success: false, error: error.message };
    if (data?.error) return { success: false, error: data.error };
    return { success: true };
  } catch (e: any) {
    return { success: false, error: e?.message ?? 'Unknown error' };
  }
}

export function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (raw.trimStart().startsWith('+')) return `+${digits}`;
  return `+${digits}`;
}
