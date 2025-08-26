// ============================================================================
// NODE.JS SERVER SETUP
// ============================================================================

// 1. Installation command:
// npm install onesignal-node express cors dotenv

// 2. package.json dependencies
/*
{
  "dependencies": {
    "onesignal-node": "^3.4.0",
    "express": "^4.18.2",
    "cors": "^2.8.5",
    "dotenv": "^16.3.1"
  }
}
*/

// 3. .env file
/*
ONESIGNAL_APP_ID=your_onesignal_app_id_here
ONESIGNAL_REST_API_KEY=your_onesignal_rest_api_key_here
PORT=3000
*/

// ============================================================================
// MAIN SERVER FILE - server.js
// ============================================================================

const express = require('express');
const cors = require('cors');
require('dotenv').config();

const OneSignal = require('onesignal-node');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());

// Initialize OneSignal client
const client = new OneSignal.Client(
  process.env.ONESIGNAL_APP_ID,
  process.env.ONESIGNAL_REST_API_KEY
);

// ============================================================================
// NOTIFICATION ROUTES
// ============================================================================

// Send notification to specific external user ID
app.post('/api/notifications/send-to-user', async (req, res) => {
  try {
    const { externalUserId, title, message, data = {} } = req.body;

    if (!externalUserId || !title || !message) {
      return res.status(400).json({
        error: 'Missing required fields: externalUserId, title, message'
      });
    }

    const notification = {
      contents: { 
        en: message 
      },
      headings: { 
        en: title 
      },
      include_external_user_ids: [externalUserId],
      data: data, // Custom data to send with notification
      ios_badgeType: 'Increase',
      ios_badgeCount: 1,
      // Android specific
      android_accent_color: 'FF9900',
      // iOS specific  
      ios_sound: 'default',
      android_sound: 'default'
    };

    const response = await client.createNotification(notification);
    
    console.log('Notification sent successfully:', response.body);
    
    res.json({
      success: true,
      message: 'Notification sent successfully',
      onesignalResponse: response.body
    });

  } catch (error) {
    console.error('Error sending notification:', error);
    res.status(500).json({
      error: 'Failed to send notification',
      details: error.message
    });
  }
});

// Send notification to multiple external user IDs
app.post('/api/notifications/send-to-multiple', async (req, res) => {
  try {
    const { externalUserIds, title, message, data = {} } = req.body;

    if (!externalUserIds || !Array.isArray(externalUserIds) || !title || !message) {
      return res.status(400).json({
        error: 'Missing required fields: externalUserIds (array), title, message'
      });
    }

    const notification = {
      contents: { 
        en: message 
      },
      headings: { 
        en: title 
      },
      include_external_user_ids: externalUserIds,
      data: data,
      ios_badgeType: 'Increase',
      ios_badgeCount: 1
    };

    const response = await client.createNotification(notification);
    
    res.json({
      success: true,
      message: `Notification sent to ${externalUserIds.length} users`,
      onesignalResponse: response.body
    });

  } catch (error) {
    console.error('Error sending notification:', error);
    res.status(500).json({
      error: 'Failed to send notification',
      details: error.message
    });
  }
});

// Send notification with tags filter
app.post('/api/notifications/send-by-tags', async (req, res) => {
  try {
    const { tags, title, message, data = {} } = req.body;

    if (!tags || !title || !message) {
      return res.status(400).json({
        error: 'Missing required fields: tags, title, message'
      });
    }

    const notification = {
      contents: { 
        en: message 
      },
      headings: { 
        en: title 
      },
      filters: tags, // Example: [{"field": "tag", "key": "user_type", "relation": "=", "value": "premium"}]
      data: data
    };

    const response = await client.createNotification(notification);
    
    res.json({
      success: true,
      message: 'Notification sent by tags',
      onesignalResponse: response.body
    });

  } catch (error) {
    console.error('Error sending notification:', error);
    res.status(500).json({
      error: 'Failed to send notification',
      details: error.message
    });
  }
});

// Send notification to all users
app.post('/api/notifications/send-to-all', async (req, res) => {
  try {
    const { title, message, data = {} } = req.body;

    if (!title || !message) {
      return res.status(400).json({
        error: 'Missing required fields: title, message'
      });
    }

    const notification = {
      contents: { 
        en: message 
      },
      headings: { 
        en: title 
      },
      included_segments: ['All'], // Send to all subscribed users
      data: data
    };

    const response = await client.createNotification(notification);
    
    res.json({
      success: true,
      message: 'Notification sent to all users',
      onesignalResponse: response.body
    });

  } catch (error) {
    console.error('Error sending notification:', error);
    res.status(500).json({
      error: 'Failed to send notification',
      details: error.message
    });
  }
});

// ============================================================================
// ADVANCED NOTIFICATION FEATURES
// ============================================================================

// Send scheduled notification
app.post('/api/notifications/schedule', async (req, res) => {
  try {
    const { externalUserId, title, message, sendAfter, data = {} } = req.body;

    if (!externalUserId || !title || !message || !sendAfter) {
      return res.status(400).json({
        error: 'Missing required fields: externalUserId, title, message, sendAfter'
      });
    }

    const notification = {
      contents: { 
        en: message 
      },
      headings: { 
        en: title 
      },
      include_external_user_ids: [externalUserId],
      send_after: sendAfter, // ISO 8601 format: "2024-01-01T12:00:00.000Z"
      data: data
    };

    const response = await client.createNotification(notification);
    
    res.json({
      success: true,
      message: 'Notification scheduled successfully',
      onesignalResponse: response.body
    });

  } catch (error) {
    console.error('Error scheduling notification:', error);
    res.status(500).json({
      error: 'Failed to schedule notification',
      details: error.message
    });
  }
});

// Send notification with image
app.post('/api/notifications/send-with-image', async (req, res) => {
  try {
    const { externalUserId, title, message, imageUrl, data = {} } = req.body;

    if (!externalUserId || !title || !message) {
      return res.status(400).json({
        error: 'Missing required fields: externalUserId, title, message'
      });
    }

    const notification = {
      contents: { 
        en: message 
      },
      headings: { 
        en: title 
      },
      include_external_user_ids: [externalUserId],
      data: data,
      // Images
      big_picture: imageUrl, // Android
      ios_attachments: imageUrl ? { id1: imageUrl } : undefined, // iOS
      // Action buttons (optional)
      buttons: [
        {
          id: 'action_1',
          text: 'View',
          icon: 'ic_menu_share'
        },
        {
          id: 'action_2', 
          text: 'Dismiss',
          icon: 'ic_menu_close_clear_cancel'
        }
      ]
    };

    const response = await client.createNotification(notification);
    
    res.json({
      success: true,
      message: 'Notification with image sent successfully',
      onesignalResponse: response.body
    });

  } catch (error) {
    console.error('Error sending notification:', error);
    res.status(500).json({
      error: 'Failed to send notification',
      details: error.message
    });
  }
});

// ============================================================================
// USER MANAGEMENT ROUTES
// ============================================================================

// Get app info
app.get('/api/app-info', async (req, res) => {
  try {
    const response = await client.viewApp();
    res.json({
      success: true,
      appInfo: response.body
    });
  } catch (error) {
    console.error('Error getting app info:', error);
    res.status(500).json({
      error: 'Failed to get app info',
      details: error.message
    });
  }
});

// Get all devices (players)
app.get('/api/devices', async (req, res) => {
  try {
    const response = await client.viewDevices({ limit: 300 });
    res.json({
      success: true,
      devices: response.body
    });
  } catch (error) {
    console.error('Error getting devices:', error);
    res.status(500).json({
      error: 'Failed to get devices',
      details: error.message
    });
  }
});

// ============================================================================
// UTILITY FUNCTIONS
// ============================================================================

// Notification helper service
class NotificationHelper {
  static createBasicNotification(title, message, externalUserId, data = {}) {
    return {
      contents: { en: message },
      headings: { en: title },
      include_external_user_ids: [externalUserId],
      data: data,
      ios_badgeType: 'Increase',
      ios_badgeCount: 1
    };
  }

  static createTagsFilter(tagKey, tagValue, relation = '=') {
    return [
      {
        field: 'tag',
        key: tagKey,
        relation: relation,
        value: tagValue
      }
    ];
  }

  static async sendNotificationSafely(notification) {
    try {
      const response = await client.createNotification(notification);
      console.log('Notification sent:', response.body);
      return { success: true, response: response.body };
    } catch (error) {
      console.error('Notification failed:', error);
      return { success: false, error: error.message };
    }
  }
}

// Example usage endpoint
app.post('/api/notifications/example-usage', async (req, res) => {
  try {
    const { userId } = req.body;
    
    // Create notification using helper
    const notification = NotificationHelper.createBasicNotification(
      'Welcome!',
      'Thanks for joining our app!',
      userId,
      { 
        screen: 'welcome',
        user_id: userId,
        timestamp: new Date().toISOString()
      }
    );

    const result = await NotificationHelper.sendNotificationSafely(notification);
    
    res.json(result);
  } catch (error) {
    res.status(500).json({
      error: 'Failed to send example notification',
      details: error.message
    });
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK',
    timestamp: new Date().toISOString(),
    service: 'OneSignal Notification Server'
  });
});

// Start server
app.listen(3000, () => {
  console.log(`OneSignal server running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health`);
});

module.exports = app;