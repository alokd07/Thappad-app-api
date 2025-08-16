// Test script specifically for status bar notifications
// Run with: node test-statusbar-notifications.js

require('dotenv').config();

const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID || '905f18ab-a737-4bc0-8658-19fdaafdf16f';
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;

async function testStatusBarNotifications() {
  console.log('📱 Testing Status Bar Notifications...\n');
  
  if (!ONESIGNAL_REST_API_KEY) {
    console.error('❌ ONESIGNAL_REST_API_KEY not configured');
    return;
  }

  // Test 1: High-priority visible notification
  console.log('📤 Test 1: High-priority status bar notification...');
  await sendStatusBarNotification();
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 2: Simple notification without extra features
  console.log('📤 Test 2: Simple status bar notification...');
  await sendSimpleNotification();
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 3: Test to all users (no targeting)
  console.log('📤 Test 3: Broadcast status bar notification...');
  await sendBroadcastNotification();
}

async function sendStatusBarNotification() {
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "🔔 Status Bar Test" },
    contents: { en: "This notification MUST appear in your status bar!" },
    include_external_user_ids: ["1"], // Target user ID 1
    
    // Critical settings for status bar visibility
    priority: 10, // Maximum priority
    content_available: true, // iOS background processing
    mutable_content: true, // iOS notification extensions
    
    // Android settings for maximum visibility
    android_accent_color: "FF231F7C",
    android_visibility: 1, // Public (shows in status bar)
    android_sound: "default",
    android_led_color: "FF231F7C",
    android_group: "thappad_notifications",
    android_group_message: "$[notif_count] new notifications",
    
    // iOS settings
    ios_sound: "default",
    ios_badgeType: "Increase",
    ios_badgeCount: 1,
    ios_category: "thappad",
    
    // Data payload
    data: {
      type: "status_bar_test",
      timestamp: new Date().toISOString(),
      should_display: "true"
    },
    
    // Timing
    send_after: new Date().toISOString()
  };

  await sendNotification(payload, 'High-Priority Status Bar Test');
}

async function sendSimpleNotification() {
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "📢 Simple Test" },
    contents: { en: "Simple notification for status bar testing" },
    include_external_user_ids: ["1"],
    
    // Minimal but essential settings
    priority: 10,
    android_sound: "default",
    ios_sound: "default",
    android_visibility: 1,
    
    data: {
      type: "simple_test"
    }
  };

  await sendNotification(payload, 'Simple Status Bar Test');
}

async function sendBroadcastNotification() {
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "📡 Broadcast Test" },
    contents: { en: "Testing broadcast notification to all users" },
    included_segments: ["All"], // Send to all users
    
    // Settings for maximum visibility
    priority: 10,
    android_sound: "default",
    ios_sound: "default",
    android_visibility: 1,
    content_available: true,
    
    data: {
      type: "broadcast_test",
      timestamp: new Date().toISOString()
    }
  };

  await sendNotification(payload, 'Broadcast Status Bar Test');
}

async function sendNotification(payload, testName) {
  try {
    console.log(`🎯 ${testName}`);
    console.log(`📤 Payload: ${JSON.stringify(payload, null, 2)}`);

    const response = await fetch('https://onesignal.com/api/v1/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Basic ${ONESIGNAL_REST_API_KEY}`,
      },
      body: JSON.stringify(payload),
    });

    const result = await response.json();

    if (response.ok) {
      console.log('✅ Notification sent successfully!');
      
      if (result.recipients > 0) {
        console.log(`🎯 Delivered to ${result.recipients} device(s)`);
        console.log('📱 Check your device status bar NOW!');
      } else {
        console.log('⚠️  No recipients found');
        console.log('🔍 Debug info:', JSON.stringify(result, null, 2));
      }
      
      if (result.errors && result.errors.length > 0) {
        console.log('⚠️  Errors/Warnings:', result.errors);
      }
      
      if (result.id) {
        console.log(`📧 Notification ID: ${result.id}`);
      }
    } else {
      console.log('❌ Failed to send notification');
      console.log('📊 Error Response:', JSON.stringify(result, null, 2));
    }
  } catch (error) {
    console.error('❌ Network error:', error.message);
  }
}

// Run the test
testStatusBarNotifications();
