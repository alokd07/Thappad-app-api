"use strict";
// OneSignal Push Notification Service
// Replaces Firebase Admin SDK with OneSignal REST API
Object.defineProperty(exports, "__esModule", { value: true });
exports.PushNotificationService = void 0;
class PushNotificationService {
    static async sendNotification(payload) {
        try {
            if (!this.ONESIGNAL_REST_API_KEY) {
                console.error('OneSignal REST API key not configured');
                return false;
            }
            // Build the OneSignal notification payload
            const oneSignalPayload = {
                app_id: this.ONESIGNAL_APP_ID,
                headings: { en: payload.title },
                contents: { en: payload.body },
                data: payload.data || {},
            };
            // Add targeting based on available identifiers
            if (payload.externalUserId) {
                oneSignalPayload.include_external_user_ids = [payload.externalUserId];
            }
            else if (payload.playerIds && payload.playerIds.length > 0) {
                oneSignalPayload.include_player_ids = payload.playerIds;
            }
            else if (payload.userId) {
                // Try external user ID first, then player ID
                oneSignalPayload.include_external_user_ids = [payload.userId];
            }
            else {
                console.error('No valid targeting criteria provided (external_user_id, player_ids, or userId)');
                return false;
            }
            // Add image if provided
            if (payload.imageUrl) {
                oneSignalPayload.big_picture = payload.imageUrl;
                oneSignalPayload.large_icon = payload.imageUrl;
            }
            // Platform-specific settings
            oneSignalPayload.android_channel_id = 'thappad-notifications';
            oneSignalPayload.priority = 10; // High priority
            oneSignalPayload.ios_badgeType = 'Increase';
            oneSignalPayload.ios_badgeCount = 1;
            const response = await fetch(this.ONESIGNAL_API_URL, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Basic ${this.ONESIGNAL_REST_API_KEY}`,
                },
                body: JSON.stringify(oneSignalPayload),
            });
            if (!response.ok) {
                const errorText = await response.text();
                console.error('OneSignal API error:', response.status, errorText);
                return false;
            }
            const result = await response.json();
            console.log('OneSignal notification sent successfully:', result);
            return true;
        }
        catch (error) {
            console.error('Error sending OneSignal notification:', error);
            return false;
        }
    }
    static async sendThappadNotification(receiverUserId, senderName, thappadType, thappadId, senderId) {
        const thappadEmojis = {
            slap: '👋',
            leg: '🦵',
            mukka: '👊',
            love: '❤️',
            xoxo: '😘'
        };
        const thappadMessages = {
            slap: 'sent you a slap!',
            leg: 'kicked you!',
            mukka: 'punched you!',
            love: 'sent you love!',
            xoxo: 'sent you kisses!'
        };
        const emoji = thappadEmojis[thappadType] || '👋';
        const message = thappadMessages[thappadType] || 'sent you a thappad!';
        const notificationData = {
            type: 'thappad',
            thappadId: thappadId.toString(),
            senderId: senderId.toString(),
            senderName,
            thappadType,
            action: 'view_thappad'
        };
        const payload = {
            externalUserId: receiverUserId,
            title: `${emoji} Thappad from ${senderName}`,
            body: `${senderName} ${message}`,
            data: notificationData,
        };
        return await this.sendNotification(payload);
    }
    static async sendCustomThappadNotification(receiverPushToken, // This is now treated as external user ID or player ID
    senderName, thappadTitle, thappadMessage, thappadId, senderId) {
        // Choose appropriate emoji based on title content
        let emoji = '👋'; // default
        if (thappadTitle.toLowerCase().includes('love') || thappadTitle.toLowerCase().includes('heart')) {
            emoji = '❤️';
        }
        else if (thappadTitle.toLowerCase().includes('mukka') || thappadTitle.toLowerCase().includes('punch')) {
            emoji = '👊';
        }
        else if (thappadTitle.toLowerCase().includes('laat') || thappadTitle.toLowerCase().includes('kick') || thappadTitle.toLowerCase().includes('leg')) {
            emoji = '🦵';
        }
        else if (thappadTitle.toLowerCase().includes('thappad') || thappadTitle.toLowerCase().includes('slap') || thappadTitle.toLowerCase().includes('crying')) {
            emoji = '👋';
        }
        else if (thappadTitle.toLowerCase().includes('xoxo')) {
            emoji = '😘';
        }
        const notificationData = {
            type: 'thappad',
            thappadId: thappadId.toString(),
            senderId: senderId.toString(),
            senderName,
            thappadType: thappadTitle,
            action: 'view_thappad'
        };
        const payload = {
            // Try to determine if this is a OneSignal player ID or external user ID
            ...(this.isOneSignalPlayerId(receiverPushToken)
                ? { playerIds: [receiverPushToken] }
                : { externalUserId: receiverPushToken }),
            title: `${emoji} ${thappadTitle} from ${senderName}`,
            body: thappadMessage,
            data: notificationData,
        };
        return await this.sendNotification(payload);
    }
    static async sendBulkNotifications(payloads) {
        const promises = payloads.map(payload => this.sendNotification(payload));
        return await Promise.all(promises);
    }
    // OneSignal player IDs are typically UUIDs (36 characters with hyphens)
    static isOneSignalPlayerId(token) {
        const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        return uuidRegex.test(token);
    }
    static validateOneSignalToken(token) {
        // OneSignal tokens can be player IDs (UUIDs) or external user IDs (any string)
        return !!(token && token.length > 0);
    }
    // Legacy method for backward compatibility - now validates OneSignal tokens
    static validateFCMToken(token) {
        return this.validateOneSignalToken(token);
    }
    // Legacy method for backward compatibility
    static validateExpoPushToken(token) {
        return this.validateOneSignalToken(token);
    }
}
exports.PushNotificationService = PushNotificationService;
PushNotificationService.ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID || '905f18ab-a737-4bc0-8658-19fdaafdf16f';
PushNotificationService.ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;
PushNotificationService.ONESIGNAL_API_URL = 'https://onesignal.com/api/v1/notifications';
exports.default = PushNotificationService;
