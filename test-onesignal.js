// Quick test script for OneSignal integration
// Run with: node test-onesignal.js

require('dotenv').config();

const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID || '905f18ab-a737-4bc0-8658-19fdaafdf16f';
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;

async function testOneSignalNotification() {
  console.log('🔔 Testing OneSignal Integration...\n');
  
  if (!ONESIGNAL_REST_API_KEY) {
    console.error('❌ ONESIGNAL_REST_API_KEY not configured in .env file');
    console.log('💡 Add this to your .env file:');
    console.log('ONESIGNAL_REST_API_KEY=your_rest_api_key_here\n');
    return;
  }

  // Test 1: Send to all subscribed users
  console.log('📤 Test 1: Sending to all subscribed users...');
  await sendToAllUsers();
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 2: Send to all users without any targeting
  console.log('📤 Test 2: Sending to all users (no targeting)...');
  await sendToAllWithoutSegment();
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 3: Send to specific external user ID
  console.log('📤 Test 3: Sending to specific external user ID...');
  await sendToExternalUserId('1'); // Try user ID 1
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test 4: Send using a different approach - target by last_session
  console.log('📤 Test 4: Sending to recently active users...');
  await sendToRecentUsers();
}

async function sendToAllUsers() {
  const testPayload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "🧪 Test Notification (All Users)" },
    contents: { en: "Testing OneSignal integration - sent to all subscribed users" },
    included_segments: ["Subscribed Users"], // Send to all subscribed users
    data: {
      type: "test",
      timestamp: new Date().toISOString()
    },
    priority: 10,
    android_accent_color: "FF231F7C",
    android_visibility: 1,
    android_sound: "default",
    ios_sound: "default",
    ios_badgeType: "Increase",
    ios_badgeCount: 1
  };

  await sendNotification(testPayload, 'All Subscribed Users');
}

async function sendToAllWithoutSegment() {
  const testPayload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "🌐 Test Notification (All Devices)" },
    contents: { en: "Testing OneSignal integration - sent to all devices without segment targeting" },
    included_segments: ["All"], // Send to all users regardless of subscription status
    data: {
      type: "test",
      timestamp: new Date().toISOString()
    },
    priority: 10,
    android_accent_color: "FF231F7C",
    android_visibility: 1,
    android_sound: "default",
    ios_sound: "default",
    ios_badgeType: "Increase",
    ios_badgeCount: 1
  };

  await sendNotification(testPayload, 'All Devices (No Segment Filter)');
}

async function sendToRecentUsers() {
  const testPayload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "⏰ Test Notification (Recent Users)" },
    contents: { en: "Testing OneSignal integration - sent to recently active users" },
    filters: [
      {
        "field": "last_session",
        "relation": ">",
        "hours_ago": 72  // Users active in last 3 days
      }
    ],
    data: {
      type: "test",
      timestamp: new Date().toISOString()
    },
    priority: 10,
    android_accent_color: "FF231F7C",
    android_visibility: 1,
    android_sound: "default",
    ios_sound: "default",
    ios_badgeType: "Increase",
    ios_badgeCount: 1
  };

  await sendNotification(testPayload, 'Recently Active Users (Last 3 Days)');
}

async function sendToExternalUserId(userId) {
  const testPayload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "🎯 Test Notification (Targeted)" },
    contents: { en: `Testing OneSignal integration - sent to user ID: ${userId}` },
    include_external_user_ids: [userId], // Target specific user
    data: {
      type: "test",
      userId: userId,
      timestamp: new Date().toISOString()
    },
    priority: 10,
    android_accent_color: "FF231F7C",
    android_visibility: 1,
    android_sound: "default",
    ios_sound: "default",
    ios_badgeType: "Increase",
    ios_badgeCount: 1
  };

  await sendNotification(testPayload, `External User ID: ${userId}`);
}

async function sendNotification(payload, target) {
  try {
    console.log(`Target: ${target}`);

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
      } else {
        console.log('⚠️  No recipients found');
        if (payload.include_external_user_ids) {
          console.log('💡 Make sure the user has logged in to the app and linked their external user ID');
        } else {
          console.log('💡 Make sure you have the app installed and subscribed to notifications');
        }
      }
      
      if (result.errors && result.errors.length > 0) {
        console.log('⚠️  Warnings:', result.errors);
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
testOneSignalNotification();
