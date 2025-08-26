import * as OneSignal from "@onesignal/node-onesignal";
import fetch from "node-fetch";
require("dotenv").config();

const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID || "";
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY || "";

interface UserSubscriptionData {
  externalUserId: string;
  deviceType: number;
  identifier?: string;
  language?: string;
  timezone?: string;
  tags?: Record<string, any>;
}

class PushNotificationService {
  private static getClient() {
    const configuration = OneSignal.createConfiguration({
      restApiKey: ONESIGNAL_REST_API_KEY,
    });
    return new OneSignal.DefaultApi(configuration);
  }

  // ✅ Create OneSignal Player
  public static async createUser(
    userData: UserSubscriptionData
  ): Promise<{ success: boolean; playerId?: string; message: string }> {
    try {
      if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
        return { success: false, message: "OneSignal not configured properly" };
      }

      const player: any = {
        app_id: ONESIGNAL_APP_ID,
        device_type: userData.deviceType,
        external_user_id: userData.externalUserId,
        identifier: userData.identifier,
        language: userData.language,
        timezone: userData.timezone,
        tags: userData.tags,
      };

      const response = await fetch("https://onesignal.com/api/v1/players", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${ONESIGNAL_REST_API_KEY}`,
        },
        body: JSON.stringify(player),
      }).then(
        (res) => res.json() as Promise<{ id?: string; [key: string]: any }>
      );

      if (response?.id) {
        return {
          success: true,
          playerId: response.id,
          message: `User created with Player ID: ${response.id}`,
        };
      }

      return {
        success: false,
        message: "Failed to create user - no player ID returned",
      };
    } catch (error: any) {
      console.error("❌ Error creating OneSignal user:", error);
      return {
        success: false,
        message: `Error creating user: ${error.message || "Unknown error"}`,
      };
    }
  }

  public static async sendNotification(
    playerIds: string[],
    title: string,
    body: string,
    data?: Record<string, any>
  ): Promise<boolean> {
    try {
      if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
        console.error("❌ OneSignal not configured");
        return false;
      }

      const payload = {
        app_id: ONESIGNAL_APP_ID,
        include_player_ids: playerIds, // ✅ correctly included here
        headings: { en: title },
        contents: { en: body },
        data: data || {},
      };

      const response = await fetch(
        "https://onesignal.com/api/v1/notifications",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${ONESIGNAL_REST_API_KEY}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json() as { id?: string; [key: string]: any };

      if (result.id) {
        console.log(`✅ Notification sent successfully with ID: ${result.id}`);
        return true;
      } else {
        console.error("❌ Failed to send notification:", result);
        return false;
      }
    } catch (error) {
      console.error("❌ Error sending notification:", error);
      return false;
    }
  }

  // ✅ Send to All Users (broadcast)
  public static async sendToAllUsers(
    title: string,
    content: string,
    data: Record<string, any> = {}
  ): Promise<boolean> {
    try {
      if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
        console.error("❌ OneSignal not configured properly");
        return false;
      }

      const client = this.getClient();
      const notification = new OneSignal.Notification();

      notification.app_id = ONESIGNAL_APP_ID;
      notification.included_segments = ["Subscribed Users"];
      notification.headings = { en: title };
      notification.contents = { en: content };
      notification.data = data;

      const result = await client.createNotification(notification);

      if (result?.id) {
        console.log(`✅ Broadcast notification sent. ID: ${result.id}`);
        return true;
      }

      return false;
    } catch (error: any) {
      console.error("❌ Error sending broadcast:", error);
      return false;
    }
  }

  // ✅ Validate Player ID
  static validateOneSignalToken(token: string): boolean {
    if (!token || typeof token !== "string") {
      return false;
    }
    const oneSignalPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    return oneSignalPattern.test(token);
  }

  // ✅ Send Custom Thappad Notification using External User ID
  public static async sendCustomThappadNotification(
    externalUserId: string,
    senderName: string,
    title: string,
    message: string,
    thappadId: number,
    senderId: number
  ): Promise<boolean> {
    try {
      if (!ONESIGNAL_APP_ID || !ONESIGNAL_REST_API_KEY) {
        console.error("❌ OneSignal not configured");
        return false;
      }

      const payload = {
        app_id: ONESIGNAL_APP_ID,
        include_external_user_ids: [externalUserId],
        headings: { en: `${senderName} sent you: ${title}` },
        contents: { en: message },
        data: {
          type: 'thappad',
          thappadId: thappadId.toString(),
          senderId: senderId.toString(),
          senderName,
          title,
          message
        },
      };

      const response = await fetch(
        "https://onesignal.com/api/v1/notifications",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Basic ${ONESIGNAL_REST_API_KEY}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const result = await response.json() as { id?: string; [key: string]: any };

      if (result.id) {
        console.log(`✅ Thappad notification sent successfully with ID: ${result.id}`);
        return true;
      } else {
        console.error("❌ Failed to send thappad notification:", result);
        return false;
      }
    } catch (error) {
      console.error("❌ Error sending thappad notification:", error);
      return false;
    }
  }
}

export default PushNotificationService;
