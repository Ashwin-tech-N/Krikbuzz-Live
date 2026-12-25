import { apiClient } from './apiClient';

export interface MatchNotificationPrefItem {
  match_id: string;
  match_name: string;
  enabled: boolean;
}

export interface NotificationStatus {
  enabled: boolean;
  subscription_count: number;
  vapid_configured: boolean;
  preferences: MatchNotificationPrefItem[];
}

export function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export const notificationService = {
  isBrowserSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    );
  },

  async getVapidPublicKey(): Promise<string> {
    const { data } = await apiClient.get<{ public_key: string }>(
      '/notifications/vapid-public-key',
    );
    return data.public_key;
  },

  async getStatus(): Promise<NotificationStatus> {
    const { data } = await apiClient.get<NotificationStatus>('/notifications/status');
    return data;
  },

  async subscribe(
    subscription: PushSubscription,
    matchIds: string[] = ['demo'],
  ): Promise<void> {
    const json = subscription.toJSON();
    await apiClient.post('/notifications/subscribe', {
      endpoint: json.endpoint,
      keys: {
        p256dh: json.keys?.p256dh ?? '',
        auth: json.keys?.auth ?? '',
      },
      match_ids: matchIds,
    });
  },

  async unsubscribe(endpoint?: string): Promise<void> {
    await apiClient.post('/notifications/unsubscribe', { endpoint });
  },

  async updateMatchPreference(
    matchId: string,
    enabled: boolean,
  ): Promise<{ match_id: string; enabled: boolean }> {
    const { data } = await apiClient.put<{ match_id: string; enabled: boolean }>(
      `/notifications/preferences/${matchId}`,
      { enabled },
    );
    return data;
  },

  async sendTest(): Promise<{ status: string; sent: number }> {
    const { data } = await apiClient.post<{ status: string; sent: number }>(
      '/notifications/test',
    );
    return data;
  },
};
