// Debug script to check OneSignal users
// Run with: node debug-onesignal-users.js

require('dotenv').config();

const ONESIGNAL_APP_ID = process.env.ONESIGNAL_APP_ID || '905f18ab-a737-4bc0-8658-19fdaafdf16f';
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;

async function debugOneSignalUsers() {
  console.log('🔍 Debugging OneSignal Users...\n');
  
  if (!ONESIGNAL_REST_API_KEY) {
    console.error('❌ ONESIGNAL_REST_API_KEY not configured');
    return;
  }

  console.log('📊 App ID:', ONESIGNAL_APP_ID);
  console.log('🔑 API Key:', ONESIGNAL_REST_API_KEY ? 'Configured ✅' : 'Missing ❌');
  console.log('\n' + '='.repeat(50) + '\n');

  // Get app details
  await getAppDetails();
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Get users/players
  await getUsers();
  
  console.log('\n' + '='.repeat(50) + '\n');
  
  // Try a test notification using dashboard-style targeting
  await sendDashboardStyleNotification();
}

async function getAppDetails() {
  console.log('📱 Fetching app details...');
  
  try {
    const response = await fetch(`https://onesignal.com/api/v1/apps/${ONESIGNAL_APP_ID}`, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${ONESIGNAL_REST_API_KEY}`,
      },
    });

    const result = await response.json();

    if (response.ok) {
      console.log('✅ App found!');
      console.log('📝 App Name:', result.name);
      console.log('👥 Players:', result.players || 'Unknown');
      console.log('📊 Messageable Players:', result.messageable_players || 'Unknown');
      console.log('🔔 Updated At:', result.updated_at);
    } else {
      console.log('❌ Failed to get app details');
      console.log('📊 Error:', JSON.stringify(result, null, 2));
    }
  } catch (error) {
    console.error('❌ Network error:', error.message);
  }
}

async function getUsers() {
  console.log('👥 Fetching users/players...');
  
  try {
    const response = await fetch(`https://onesignal.com/api/v1/players?app_id=${ONESIGNAL_APP_ID}&limit=10`, {
      method: 'GET',
      headers: {
        'Authorization': `Basic ${ONESIGNAL_REST_API_KEY}`,
      },
    });

    const result = await response.json();

    if (response.ok) {
      console.log(`✅ Found ${result.total_count} total players`);
      
      if (result.players && result.players.length > 0) {
        console.log(`📱 Showing first ${result.players.length} players:\n`);
        
        result.players.forEach((player, index) => {
          console.log(`Player ${index + 1}:`);
          console.log(`  🆔 ID: ${player.id}`);
          console.log(`  🏷️  External User ID: ${player.external_user_id || 'Not set'}`);
          console.log(`  📱 Device Type: ${getDeviceType(player.device_type)}`);
          console.log(`  🔔 Subscribed: ${player.notification_types > 0 ? 'Yes' : 'No'}`);
          console.log(`  🕐 Last Active: ${player.last_active ? new Date(player.last_active * 1000).toLocaleString() : 'Unknown'}`);
          console.log(`  ⚙️  Session Count: ${player.session_count || 0}`);
          console.log(`  📍 Tags: ${JSON.stringify(player.tags || {})}`);
          console.log('');
        });
      } else {
        console.log('📭 No players found');
      }
    } else {
      console.log('❌ Failed to get players');
      console.log('📊 Error:', JSON.stringify(result, null, 2));
    }
  } catch (error) {
    console.error('❌ Network error:', error.message);
  }
}

async function sendDashboardStyleNotification() {
  console.log('📤 Sending dashboard-style notification...');
  
  // This mimics how OneSignal dashboard sends notifications
  const payload = {
    app_id: ONESIGNAL_APP_ID,
    headings: { en: "🎯 Dashboard Style Test" },
    contents: { en: "Testing notification exactly like OneSignal dashboard sends them" },
    // Don't specify any targeting - let OneSignal decide
    data: {
      type: "dashboard_test",
      timestamp: new Date().toISOString()
    }
  };

  try {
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
      console.log('✅ Dashboard-style notification sent!');
      
      if (result.recipients > 0) {
        console.log(`🎯 Delivered to ${result.recipients} device(s)`);
        console.log('🎉 This targeting method works!');
      } else {
        console.log('⚠️  No recipients found with dashboard-style targeting');
      }
      
      if (result.errors && result.errors.length > 0) {
        console.log('⚠️  Warnings:', result.errors);
      }
      
      console.log('📊 Full result:', JSON.stringify(result, null, 2));
    } else {
      console.log('❌ Failed to send dashboard-style notification');
      console.log('📊 Error Response:', JSON.stringify(result, null, 2));
    }
  } catch (error) {
    console.error('❌ Network error:', error.message);
  }
}

function getDeviceType(type) {
  const types = {
    0: 'iOS',
    1: 'Android',
    2: 'Amazon',
    3: 'WindowsPhone',
    4: 'ChromeApp',
    5: 'ChromeWebsite',
    6: 'WindowsPhone',
    7: 'Safari',
    8: 'Firefox',
    9: 'MacOS',
    10: 'Alexa',
    11: 'Email',
    12: 'For SMS'
  };
  return types[type] || `Unknown (${type})`;
}

// Run the debug
debugOneSignalUsers();
