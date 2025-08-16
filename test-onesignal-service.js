require('dotenv').config();

// Simple test script to verify OneSignal integration
async function testOneSignalService() {
  try {
    console.log('🧪 Testing OneSignal Service Integration...\n');

    // Import the service with tsx for TypeScript support
    const { spawn } = require('child_process');
    
    // Use tsx to run TypeScript files directly
    const testScript = `
      require('dotenv').config();
      const PushNotificationService = require('./src/pushNotificationService.ts').default;
      
      async function runTest() {
        try {
          console.log('🔧 Testing OneSignal configuration...');
          const result = await PushNotificationService.testConfiguration();
          console.log('✅ Test result:', JSON.stringify(result, null, 2));
          
          console.log('\\n🎯 Testing notification to external user ID 1...');
          const notificationResult = await PushNotificationService.sendNotification({
            externalUserId: '1',
            title: 'Test Notification',
            body: 'This is a test notification from the fixed OneSignal service!',
            data: { test: true }
          });
          console.log('📤 Notification sent:', notificationResult);
        } catch (error) {
          console.error('❌ Test error:', error);
        }
      }
      
      runTest();
    `;

    const child = spawn('npx', ['tsx', '-e', testScript], {
      stdio: 'inherit',
      cwd: process.cwd()
    });

    child.on('close', (code) => {
      console.log(`\n🏁 Test completed with exit code ${code}`);
    });

  } catch (error) {
    console.error('❌ Error running test:', error);
  }
}

testOneSignalService();
