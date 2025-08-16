# Backend OneSignal Migration Guide

This document outlines the backend migration from Firebase Cloud Messaging (FCM) to OneSignal for the Thappad API.

## Changes Made

### Dependencies Updated
- ✅ **Removed**: `firebase-admin` package
- ✅ **Added**: Native OneSignal REST API implementation (no additional packages needed)

### Environment Variables
**New Required Variables** (add to `.env`):
```bash
ONESIGNAL_APP_ID=905f18ab-a737-4bc0-8658-19fdaafdf16f
ONESIGNAL_REST_API_KEY=your_rest_api_key_here
```

**Deprecated Variables** (can be removed):
- `FIREBASE_PROJECT_ID`
- `FIREBASE_PRIVATE_KEY_ID`
- `FIREBASE_PRIVATE_KEY`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_CLIENT_ID`
- `FIREBASE_CLIENT_CERT_URL`

### Code Changes

#### 1. Push Notification Service (`src/pushNotificationService.ts`)
- **Before**: Used Firebase Admin SDK
- **After**: Uses OneSignal REST API
- **Key Changes**:
  - Replaced FCM message format with OneSignal format
  - Added support for OneSignal player IDs and external user IDs
  - Updated validation methods for OneSignal tokens
  - Added automatic detection of player ID vs external user ID

#### 2. API Endpoints (`src/router.ts`)
- **Updated validation**: Now uses `validateOneSignalToken()` instead of `validateFCMToken()`
- **Improved comments**: Added clarity that `expoPushToken` now stores OneSignal tokens
- **Enhanced error messages**: Updated to reflect OneSignal terminology

### Token Types Supported

| Token Type | Description | Example Format |
|------------|-------------|----------------|
| **Player ID** | OneSignal's internal user identifier | `8f6a7e4d-7c1b-4e5f-9a3d-2b8c6d1f0e4a` |
| **External User ID** | Your app's user identifier | `user_123` or `alok@example.com` |
| **Push Token** | Device-specific push token | Various formats depending on platform |

### API Compatibility

The following endpoints maintain backward compatibility:
- `POST /register` - Still accepts `expoPushToken` (now OneSignal token)
- `POST /login` - Still accepts `expoPushToken` (now OneSignal token)
- `PUT /users/:userId/push-token` - Still accepts `expoPushToken` (now OneSignal token)
- `POST /send-notification` - Still accepts `expoPushToken` (now OneSignal token)

### Database Schema

**No database changes required!** The existing schema continues to work:
- `users.expoPushToken` - Now stores OneSignal player ID or external user ID
- `userDevices.expoPushToken` - Now stores OneSignal player ID
- `userDevices.deviceInfo` - Now includes `"platform": "OneSignal"`

## Setup Instructions

### 1. Get OneSignal REST API Key
1. Go to [OneSignal Dashboard](https://dashboard.onesignal.com/)
2. Select your app: "thappad" (App ID: 905f18ab-a737-4bc0-8658-19fdaafdf16f)
3. Go to Settings > Keys & IDs
4. Copy the "REST API Key"

### 2. Configure Android Notification Channels (Optional)
If you want to use custom notification channels:
1. In OneSignal Dashboard, go to Settings > Platforms
2. Click on Android (Google Android FCM)
3. Scroll down to "Advanced Settings"
4. Add a new channel:
   - **Channel ID**: `thappad-notifications`
   - **Channel Name**: `Thappad Notifications`
   - **Importance**: High
   - **Sound**: Default
   - **Vibration**: Default

**Note**: If you don't create custom channels, OneSignal will use the default channel automatically.

### 3. Update Environment Variables
Add to your `.env` file:
```bash
ONESIGNAL_APP_ID=905f18ab-a737-4bc0-8658-19fdaafdf16f
ONESIGNAL_REST_API_KEY=your_actual_rest_api_key_here
```

### 4. Remove Firebase Dependencies
```bash
npm uninstall firebase-admin
```

### 5. Test the Migration
Test with a sample notification:
```bash
curl -X POST http://localhost:3000/send-notification \
  -H "Content-Type: application/json" \
  -d '{
    "expoPushToken": "user_123",
    "title": "Test Notification",
    "body": "Testing OneSignal integration"
  }'
```

**Or use the included test script**:
```bash
node test-onesignal.js
```
This will send a test notification to all subscribed users.

## OneSignal Features Available

### Advanced Targeting
```javascript
// Target by external user ID
{
  externalUserId: "user_123"
}

// Target by OneSignal player ID
{
  playerIds: ["8f6a7e4d-7c1b-4e5f-9a3d-2b8c6d1f0e4a"]
}

// Target multiple users
{
  playerIds: ["id1", "id2", "id3"]
}
```

### Rich Notifications
```javascript
{
  title: "Thappad from John",
  body: "John sent you a slap!",
  imageUrl: "https://example.com/image.jpg",
  data: {
    type: "thappad",
    senderId: "123",
    action: "view_thappad"
  }
}
```

### Platform-Specific Settings
- **Android**: Custom channel ID, high priority, badge count
- **iOS**: Badge increment, sound configuration
- **Web**: Icon, click actions

## Migration Benefits

✅ **Better Delivery Rates**: OneSignal has superior delivery rates compared to FCM  
✅ **Advanced Analytics**: Detailed delivery, open, and click tracking  
✅ **User Segmentation**: Target users based on behavior, location, etc.  
✅ **Rich Media**: Support for images, action buttons, and rich content  
✅ **Cross-Platform**: Unified API for iOS, Android, and Web  
✅ **No Firebase Dependency**: Simplified infrastructure  

## Troubleshooting

### Common Issues

1. **"OneSignal API error: 400 Could not find android_channel_id"**
   - **Solution**: Either create the channel in OneSignal dashboard or remove the `android_channel_id` from the payload
   - **Fixed**: The updated service now uses OneSignal's default channel instead of custom channel
   - **Optional**: Create custom channels in OneSignal dashboard if you need specific notification behaviors

2. **"OneSignal REST API key not configured"**
2. **"OneSignal REST API key not configured"**
   - Ensure `ONESIGNAL_REST_API_KEY` is set in your environment

3. **"No valid targeting criteria provided"**
3. **"No valid targeting criteria provided"**
   - Make sure you're providing either `externalUserId`, `playerIds`, or `userId`

4. **Token validation fails**
   - OneSignal tokens can be any string for external user IDs
   - Player IDs are UUID format: `xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx`

### Testing Tips

1. **Use External User IDs**: Easier to manage than player IDs
2. **Test on Physical Devices**: OneSignal requires real devices for testing
3. **Check OneSignal Dashboard**: Monitor delivery status and analytics
4. **Use OneSignal's Test Feature**: Send test notifications from the dashboard

## Next Steps

1. **Deploy the updated backend** with OneSignal integration
2. **Configure external user IDs** in your frontend to link app users with OneSignal
3. **Implement user segmentation** for targeted notifications
4. **Set up analytics tracking** to monitor notification performance
5. **Consider A/B testing** for notification content optimization
