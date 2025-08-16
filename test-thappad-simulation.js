// Test script that simulates the actual thappad notification flow
// but uses the working broadcast method for debugging
// Run with: node test-thappad-simulation.js

require('dotenv').config();

const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID || '905f18ab-a737-4bc0-8658-19fdaafdf16f';
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;

async function testThappadNotificationFlow() {
  console.log('🎯 Testing Thappad Notification Flow...\n');
  
  if (!ONESIGNAL_REST_API_KEY) {
    console.error('❌ ONESIGNAL_REST_API_KEY not configured');
    return;
  }

  // Test the exact same notification that would be sent via thappad API
  // but using broadcast (which we know works) instead of external user ID targeting
  console.log('📤 Simulating thappad notification with broadcast targeting...');
  await sendThappadStyleNotificationBroadcast();
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Test using segments instead of external user IDs
  console.log('📤 Testing with "Subscribed Users" segment...');
  await sendThappadStyleNotificationToSubscribed();
}

async function sendThappadStyleNotificationBroadcast() {
  // This exactly mimics your PushNotificationService.sendCustomThappadNotification
  // but uses broadcast instead of external user ID
  const emoji = '👋';
  const senderName = 'Test User';
  const title = 'Status Bar Test';
  const message = 'This should appear in your status bar when app is closed!';
  
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: `${emoji} ${title} from ${senderName}` },
    contents: { en: message },
    
    // Use broadcast instead of external user ID targeting
    included_segments: ["All"], // This worked in our previous test
    
    // Same notification data as your actual thappad notifications
    data: {
      type: 'thappad',
      thappadId: '999',
      senderId: '3',
      senderName: senderName,
      thappadType: title,
      action: 'view_thappad'
    },
    
    // Copy all the status bar settings from your service
    priority: 10,
    content_available: true,
    mutable_content: true,
    
    // Android settings for status bar visibility
    android_accent_color: "FF231F7C",
    android_visibility: 1,
    android_sound: "default",
    android_led_color: "FF231F7C",
    android_group: "thappad_notifications",
    android_group_message: "$[notif_count] new thappads",
    
    // iOS settings
    ios_sound: "default",
    ios_badgeType: "Increase",
    ios_badgeCount: 1,
    ios_category: "thappad",
    
    // Force immediate delivery
    send_after: new Date().toISOString()
  };

  await sendNotification(payload, 'Thappad-Style Broadcast Notification');
}

async function sendThappadStyleNotificationToSubscribed() {
  // Try using "Subscribed Users" segment instead of "All"
  const emoji = '👋';
  const senderName = 'Test User';
  const title = 'Subscribed Users Test';
  const message = 'Testing with Subscribed Users segment!';
  
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: `${emoji} ${title} from ${senderName}` },
    contents: { en: message },
    
    // Target only subscribed users
    included_segments: ["Subscribed Users"],
    
    data: {
      type: 'thappad',
      thappadId: '998',
      senderId: '3',
      senderName: senderName,
      thappadType: title,
      action: 'view_thappad'
    },
    
    // Essential settings for status bar display
    priority: 10,
    android_visibility: 1,
    android_sound: "default",
    ios_sound: "default",
    content_available: true
  };

  await sendNotification(payload, 'Thappad-Style Subscribed Users Notification');
}

async function sendNotification(payload, testName) {
  try {
    console.log(`🎯 ${testName}`);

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
        console.log('📱 CHECK YOUR STATUS BAR NOW!');
        console.log('🔄 Close your app completely and check if notification appears');
      } else {
        console.log('⚠️  No recipients found');
      }
      
      if (result.errors && result.errors.length > 0) {
        console.log('⚠️  Errors:', result.errors);
      }
      
      if (result.id) {
        console.log(`📧 Notification ID: ${result.id}`);
      }
      
      console.log('📊 Full result:', JSON.stringify(result, null, 2));
    } else {
      console.log('❌ Failed to send notification');
      console.log('📊 Error Response:', JSON.stringify(result, null, 2));
    }
  } catch (error) {
    console.error('❌ Network error:', error.message);
  }
}

// Instructions
console.log('🔔 TESTING INSTRUCTIONS:');
console.log('1. Make sure your app is CLOSED (not just minimized)');
console.log('2. Run this test');
console.log('3. Check your status bar for notifications');
console.log('4. If notifications appear with broadcast but not with targeting,');
console.log('   the issue is with external user ID linking\n');

// Run the test
testThappadNotificationFlow();
