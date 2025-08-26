// src/onesignalClient.ts
import { Client as OneSignalClient } from 'onesignal-node';
require("dotenv").config();

const REST_API_KEY = "os_v2_app_sbprrk5hg5f4bbsydh62v7prn5semn7bgorubw4gxsquipt2ngbefg3k6vz2n65ony7azvnwl2qbzhazvx7lrzlbyttvikauwh76hiq";
const APP_ID = "905f18ab-a737-4bc0-8658-19fdaafdf16f";

// Validate environment variables
if (!REST_API_KEY || !APP_ID) {
  throw new Error(
    "Missing required OneSignal environment variables: ONE_SIGNAL_REST_API_KEY and ONE_SIGNAL_APP_ID"
  );
}

const client = new OneSignalClient(APP_ID, REST_API_KEY);

// Interface for notification data
interface NotificationData {
  [key: string]: any;
}

// Interface for notification options
interface NotificationOptions {
  data?: NotificationData;
  subtitle?: string;
  imageUrl?: string;
  actionButtons?: Array<{
    id: string;
    text: string;
    icon?: string;
  }>;
  sendAfter?: string; // ISO 8601 date string
  url?: string;
  webUrl?: string;
  iosBadgeType?: "None" | "SetTo" | "Increase";
  iosBadgeCount?: number;
}

export async function sendNotificationToExternalId(
  externalId: string,
  heading: string,
  message: string,
  options: NotificationOptions = {}
): Promise<any> {
  try {
    const notification = {
      app_id: APP_ID,
      headings: { en: heading },
      contents: { en: message },
      include_external_user_ids: [externalId],
      android_accent_color: 'FF9900',
      ...(options.subtitle
        ? { subtitle: { en: options.subtitle } }
        : {}),
      ...(() => {
        const { subtitle, ...rest } = options;
        return rest;
      })(),
    };

    const response = await client.createNotification(notification);
    return response;
  } catch (err: any) {
    console.error("❌ Error sending notification:", {
      error: err.body || err.message || err,
      externalId,
      heading,
      message,
    });
    throw err;
  }
}

export async function sendNotificationToMultipleExternalIds(
  externalIds: string[],
  heading: string,
  message: string,
  options: NotificationOptions = {}
): Promise<any> {
  try {
    const notification = {
      app_id: APP_ID,
      headings: { en: heading },
      contents: { en: message },
      include_external_user_ids: externalIds,
      android_accent_color: 'FF9900',
      ...(options.subtitle
        ? { subtitle: { en: options.subtitle } }
        : {}),
      ...(() => {
        const { subtitle, ...rest } = options;
        return rest;
      })(),
    };

    const response = await client.createNotification(notification);
    return response;
  } catch (err: any) {
    console.error("❌ Error sending notification:", {
      error: err.body || err.message || err,
      externalIds,
      heading,
      message,
    });
    throw err;
  }
}