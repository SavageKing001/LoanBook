import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { classifyLoans } from './overdueUtils';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

export async function registerForPushNotifications(): Promise<string | null> {
  if (!Device.isDevice) return null;

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') return null;

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'LoanBook Alerts',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: '#D4A843',
    });
  }

  try {
    const tokenData = await Notifications.getExpoPushTokenAsync();
    return tokenData.data;
  } catch {
    return null;
  }
}

export async function savePushToken(userId: string, token: string): Promise<void> {
  try {
    await supabase
      .from('push_tokens')
      .upsert(
        { user_id: userId, token, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );
  } catch (e) {
    console.error('[notificationUtils] savePushToken error:', e);
  }
}

export async function scheduleOverdueNotifications(
  loans: any[],
  schedules: any[]
): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    const classifications = classifyLoans(loans, schedules);
    const now = new Date();

    for (const loan of loans) {
      const cls = classifications[loan.id];
      if (!cls) continue;

      if (cls.classification === 'overdue') {
        await Notifications.scheduleNotificationAsync({
          content: {
            title: '⚠️ Overdue Loan',
            body: `${loan.borrower_name} — ₹${cls.overdueAmount.toLocaleString()} overdue by ${cls.daysOverdue} day(s)`,
            data: { loanId: loan.id },
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: 5,
            repeats: false,
          },
        });
      } else if (cls.classification === 'due_soon' && cls.nextDueDate) {
        const dueDate = new Date(cls.nextDueDate + 'T09:00:00');
        if (dueDate > now) {
          await Notifications.scheduleNotificationAsync({
            content: {
              title: '📅 Payment Due Soon',
              body: `${loan.borrower_name} — payment due in ${cls.daysToDue} day(s)`,
              data: { loanId: loan.id },
            },
            trigger: {
              type: Notifications.SchedulableTriggerInputTypes.DATE,
              date: dueDate,
            },
          });
        }
      }
    }
  } catch (e) {
    console.error('[notificationUtils] scheduleOverdueNotifications error:', e);
  }
}

export async function cancelAllNotifications(): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
  } catch (e) {
    console.error('[notificationUtils] cancelAllNotifications error:', e);
  }
}
