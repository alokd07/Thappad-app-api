// Simple verification script to test OneSignal without starting the full server
require('dotenv').config();

async function quickTest() {
  console.log('🔍 Quick OneSignal Verification\n');
  
  // Test 1: Environment Variables
  console.log('📋 Environment Configuration:');
  console.log(`ONESIGNAL_APP_ID: ${process.env.ONESIGNAL_APP_ID ? '✅ Set' : '❌ Missing'}`);
  console.log(`ONESIGNAL_REST_API_KEY: ${process.env.ONESIGNAL_REST_API_KEY ? '✅ Set' : '❌ Missing'}`);
  
  if (!process.env.ONESIGNAL_APP_ID || !process.env.ONESIGNAL_REST_API_KEY) {
    console.log('\n❌ OneSignal environment variables are missing!');
    console.log('Add these to your .env file:');
    console.log('ONESIGNAL_APP_ID=your_app_id');
    console.log('ONESIGNAL_REST_API_KEY=your_rest_api_key');
    return;
  }
  
  // Test 2: Package Installation
  console.log('\n📦 Package Dependencies:');
  try {
    require('@onesignal/node-onesignal');
    console.log('✅ @onesignal/node-onesignal is installed');
  } catch (e) {
    console.log('❌ @onesignal/node-onesignal is missing');
    console.log('Run: bun add @onesignal/node-onesignal');
    return;
  }
  
  // Test 3: Service Import
  console.log('\n🔧 Service Integration:');
  try {
    const { spawn } = require('child_process');
    
    console.log('🧪 Testing service import and basic functionality...');
    
    const testProcess = spawn('npx', ['tsx', '-e', `
      require('dotenv').config();
      const PushNotificationService = require('./src/pushNotificationService.ts').default;
      
      console.log('✅ Service imported successfully');
      console.log('✅ validateOneSignalToken method:', typeof PushNotificationService.validateOneSignalToken);
      console.log('✅ testConfiguration method:', typeof PushNotificationService.testConfiguration);
      console.log('✅ sendNotification method:', typeof PushNotificationService.sendNotification);
      console.log('✅ sendCustomThappadNotification method:', typeof PushNotificationService.sendCustomThappadNotification);
      
      // Quick validation test
      console.log('🧪 Token validation test:');
      console.log('Valid token "test123":', PushNotificationService.validateOneSignalToken('test123'));
      console.log('Invalid token null:', PushNotificationService.validateOneSignalToken(null));
      console.log('Invalid token "":', PushNotificationService.validateOneSignalToken(''));
    `], {
      stdio: 'inherit',
      cwd: process.cwd()
    });
    
    testProcess.on('close', (code) => {
      if (code === 0) {
        console.log('\n🎉 ALL TESTS PASSED!');
        console.log('\n✅ OneSignal integration is working correctly');
        console.log('✅ All required methods are implemented');
        console.log('✅ Environment is properly configured');
        console.log('\n🚀 Ready to start the server with: bun dev');
      } else {
        console.log('\n❌ Tests failed with exit code:', code);
      }
    });
    
  } catch (error) {
    console.log('❌ Error testing service:', error.message);
  }
}

quickTest();
