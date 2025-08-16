const OneSignal = require("@onesignal/node-onesignal");
const { drizzle } = require('drizzle-orm/libsql');
const { createClient } = require('@libsql/client');
const { eq, and } = require('drizzle-orm');
const { users, userDevices } = require('./schema.ts');

const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID;
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;

// Configure OneSignal client
const configuration = OneSignal.createConfiguration({
  restApiKey: ONESIGNAL_REST_API_KEY,
});
const client = new OneSignal.DefaultApi(configuration);

// Database connection helper
const getDbConnection = () => {
  const dbClient = createClient({
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN!,
  });
  return drizzle(dbClient);
};

interface NotificationData {
  externalUserId: string;
  title: string;
  body: string;
  data?: Record<string, any>;
}

class PushNotificationService {
  // Validate OneSignal token format
  static validateOneSignalToken(token: any): boolean {
    if (!token || typeof token !== 'string') return false;
    // OneSignal subscription IDs are typically 36 character UUIDs
    // External user IDs can be any string, so we'll be more lenient
    return token.length > 0 && token.length <= 255;
  }

  // Test OneSignal configuration
  static async testConfiguration() {
    try {
      if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
        return {
          success: false,
          message: 'OneSignal configuration missing. Check ONESIGNAL_APP_ID and ONESIGNAL_REST_API_KEY environment variables.'
        };
      }

      // Try to send a test notification to all subscribed users
      const testNotification = new OneSignal.Notification();
      testNotification.app_id = ONESIGNAL_APP_ID;
      testNotification.included_segments = ['Subscribed Users'];
      testNotification.headings = { en: '🧪 Test Notification' };
      testNotification.contents = { en: 'OneSignal configuration test successful!' };
      testNotification.data = { test: true };

      const result = await client.createNotification(testNotification);
      
      return {
        success: true,
        message: 'OneSignal configuration is working',
        result: result
      };
    } catch (error: any) {
      console.error('OneSignal test error:', error);
      return {
        success: false,
        message: 'OneSignal configuration test failed',
        error: error?.message || String(error)
      };
    }
  }

  // Send notification to external user ID (user's database ID)
  static async sendNotification({ externalUserId, title, body, data = {} }: NotificationData): Promise<boolean> {
    try {
      if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
        console.error('❌ OneSignal not configured properly');
        return false;
      }

      console.log(`🔔 Sending notification to external user ID: ${externalUserId}`);

      const notification = new OneSignal.Notification();
      notification.app_id = ONESIGNAL_APP_ID;
      
      // Use the correct property name for external user IDs
      notification.include_external_user_ids = [externalUserId.toString()];
      
      notification.headings = { en: title };
      notification.contents = { en: body };
      notification.data = data;
      
      // Enhanced notification settings
      notification.priority = 10;
      notification.android_accent_color = "FF231F7C";
      notification.android_visibility = 1;
      notification.android_sound = "default";
      notification.ios_sound = "default";
      notification.ios_badge_type = "Increase";
      notification.ios_badge_count = 1;

      const result = await client.createNotification(notification);
      
      if (result && result.id) {
        console.log(`✅ Notification sent successfully. ID: ${result.id}, Recipients: ${result.recipients || 0}`);
        return true;
      } else {
        console.log('⚠️ Notification sent but no recipients found');
        return false;
      }
    } catch (error: any) {
      console.error('❌ Error sending OneSignal notification:', error?.message || error);
      
      // If external user ID targeting fails, try sending to all subscribed users as fallback
      if (error?.code === 400 && error?.body?.errors?.includes('You must include which players, segments, or tags you wish to send this notification to.')) {
        console.log('🔄 Retrying with segment targeting as fallback...');
        try {
          const fallbackNotification = new OneSignal.Notification();
          fallbackNotification.app_id = ONESIGNAL_APP_ID;
          fallbackNotification.included_segments = ['Subscribed Users'];
          fallbackNotification.headings = { en: `${title} (Broadcast)` };
          fallbackNotification.contents = { en: `${body} - Sent to all users as external user ${externalUserId} not found` };
          fallbackNotification.data = { ...data, fallback: true, originalExternalUserId: externalUserId };
          
          const fallbackResult = await client.createNotification(fallbackNotification);
          console.log(`🔄 Fallback notification sent successfully. ID: ${fallbackResult.id}`);
          return true;
        } catch (fallbackError: any) {
          console.error('❌ Fallback notification also failed:', fallbackError?.message || fallbackError);
        }
      }
      
      return false;
    }
  }

  // Send custom thappad notification
  static async sendCustomThappadNotification(
    receiverExternalUserId: string | number, 
    senderName: string, 
    title: string, 
    message: string, 
    thappadId: number, 
    senderId: number
  ): Promise<boolean> {
    try {
      console.log(`🎯 Sending thappad notification to user ${receiverExternalUserId}`);

      const notificationData = {
        type: 'thappad',
        thappadId: thappadId,
        senderId: senderId,
        senderName: senderName,
        title: title,
        message: message
      };

      return await this.sendNotification({
        externalUserId: receiverExternalUserId.toString(),
        title: `${senderName} sent you: ${title}`,
        body: message || `${title} from ${senderName}`,
        data: notificationData
      });
    } catch (error: any) {
      console.error('❌ Error sending thappad notification:', error);
      return false;
    }
  }

  // Send notification to all users
  static async sendToAllUsers(title: string, content: string, data: Record<string, any> = {}): Promise<boolean> {
    try {
      if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
        console.error('❌ OneSignal not configured properly');
        return false;
      }

      const notification = new OneSignal.Notification();
      notification.app_id = ONESIGNAL_APP_ID;
      notification.included_segments = ['Subscribed Users'];
      notification.headings = { en: title };
      notification.contents = { en: content };
      notification.data = data;

      const result = await client.createNotification(notification);
      
      if (result && result.id) {
        console.log(`✅ Broadcast notification sent successfully. ID: ${result.id}, Recipients: ${result.recipients}`);
        return true;
      }
      return false;
    } catch (error: any) {
      console.error('❌ Error sending broadcast notification:', error);
      return false;
    }
  }

  // Legacy methods for backward compatibility
  static async notify(user: any, title: string, content: string, track?: any): Promise<boolean> {
    return await this.sendNotification({
      externalUserId: user.id.toString(),
      title: title,
      body: content,
      data: { track: track }
    });
  }

  static async notifyAllUser(users: any, content: string, job: any = null, title: string): Promise<boolean> {
    return await this.sendToAllUsers(title, content, { job: job });
  }
}

export default PushNotificationService;
