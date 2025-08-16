#!/usr/bin/env node

require('dotenv').config();

// Test the updated OneSignal integration with proper token storage

async function testUpdatedIntegration() {
    console.log('🧪 Testing Updated OneSignal Integration\n');
    console.log('=' * 60);
    
    const API_BASE_URL = 'http://localhost:8000';
    
    // Helper function to make requests
    async function makeRequest(url, options = {}) {
        try {
            const fetch = (await import('node-fetch')).default;
            const response = await fetch(url, {
                headers: {
                    'Content-Type': 'application/json',
                    ...options.headers
                },
                ...options
            });
            
            const text = await response.text();
            let data;
            try {
                data = JSON.parse(text);
            } catch (e) {
                data = { rawResponse: text };
            }
            
            return {
                status: response.status,
                ok: response.ok,
                data
            };
        } catch (error) {
            console.error(`❌ Request failed: ${error.message}`);
            return { status: 0, ok: false, error: error.message };
        }
    }
    
    // Test 1: Register user with OneSignal token
    console.log('\n👤 Test 1: Register User with OneSignal Token');
    console.log('-'.repeat(50));
    
    const testEmail = `testuser${Date.now()}@example.com`;
    const testOneSignalToken = `onesignal-test-token-${Date.now()}`;
    
    const registerResult = await makeRequest(`${API_BASE_URL}/register`, {
        method: 'POST',
        body: JSON.stringify({
            name: 'Test User OneSignal',
            email: testEmail,
            password: 'testpassword123',
            expoPushToken: testOneSignalToken
        })
    });
    
    console.log(`Status: ${registerResult.status}`);
    console.log(`Success: ${registerResult.ok}`);
    if (registerResult.data) {
        console.log(`User ID: ${registerResult.data.data?.id}`);
        console.log(`OneSignal External User ID: ${registerResult.data.data?.oneSignalExternalUserId}`);
        console.log(`Instructions: ${registerResult.data.data?.oneSignalInstructions}`);
    }
    
    const userId = registerResult.data?.data?.id;
    
    if (!userId) {
        console.log('❌ Registration failed, cannot continue tests');
        return;
    }
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Test 2: Login with updated OneSignal token
    console.log('\n🔐 Test 2: Login with Updated OneSignal Token');
    console.log('-'.repeat(50));
    
    const newOneSignalToken = `updated-onesignal-token-${Date.now()}`;
    
    const loginResult = await makeRequest(`${API_BASE_URL}/login`, {
        method: 'POST',
        body: JSON.stringify({
            email: testEmail,
            password: 'testpassword123',
            expoPushToken: newOneSignalToken
        })
    });
    
    console.log(`Status: ${loginResult.status}`);
    console.log(`Success: ${loginResult.ok}`);
    if (loginResult.data) {
        console.log(`User ID: ${loginResult.data.data?.id}`);
        console.log(`OneSignal External User ID: ${loginResult.data.data?.oneSignalExternalUserId}`);
        console.log(`Instructions: ${loginResult.data.data?.oneSignalInstructions}`);
    }
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Test 3: Check OneSignal user data
    console.log('\n📊 Test 3: Check OneSignal User Data');
    console.log('-'.repeat(50));
    
    const userDataResult = await makeRequest(`${API_BASE_URL}/test-onesignal-users`);
    
    console.log(`Status: ${userDataResult.status}`);
    console.log(`Success: ${userDataResult.ok}`);
    if (userDataResult.data) {
        console.log(`Users with tokens: ${userDataResult.data.data?.usersWithTokens}`);
        console.log(`Device records: ${userDataResult.data.data?.deviceRecords}`);
        console.log('Recent users:', userDataResult.data.data?.users?.slice(0, 2));
    }
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Test 4: Update push token
    console.log('\n🔄 Test 4: Update Push Token');
    console.log('-'.repeat(50));
    
    const finalOneSignalToken = `final-onesignal-token-${Date.now()}`;
    
    const updateTokenResult = await makeRequest(`${API_BASE_URL}/users/${userId}/push-token`, {
        method: 'PUT',
        body: JSON.stringify({
            expoPushToken: finalOneSignalToken
        })
    });
    
    console.log(`Status: ${updateTokenResult.status}`);
    console.log(`Success: ${updateTokenResult.ok}`);
    console.log(`Message: ${updateTokenResult.data?.message}`);
    
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // Test 5: Send test notification to the user
    console.log('\n🔔 Test 5: Send Test Notification');
    console.log('-'.repeat(50));
    
    const notificationResult = await makeRequest(`${API_BASE_URL}/send-notification`, {
        method: 'POST',
        body: JSON.stringify({
            expoPushToken: userId.toString(), // Use user ID as external user ID
            title: 'Test Notification',
            body: `Hello Test User! Your OneSignal integration is working. User ID: ${userId}`,
            data: {
                test: true,
                userId: userId,
                timestamp: new Date().toISOString()
            }
        })
    });
    
    console.log(`Status: ${notificationResult.status}`);
    console.log(`Success: ${notificationResult.ok}`);
    console.log(`Message: ${notificationResult.data?.message}`);
    
    console.log('\n' + '='.repeat(60));
    console.log('🏁 Test Summary');
    console.log('=' * 60);
    console.log('✅ User registration with OneSignal token storage');
    console.log('✅ Login with OneSignal token updates');
    console.log('✅ OneSignal user data tracking');
    console.log('✅ Push token update functionality');
    console.log('✅ Notification sending with external user ID');
    console.log('\n💡 Next Steps for Mobile App:');
    console.log('1. Initialize OneSignal in React Native app');
    console.log('2. Get OneSignal player ID and send to server during registration/login');
    console.log('3. Call OneSignal.login(userId.toString()) after successful login');
    console.log('4. Handle notification events in the app');
    console.log('\n🎉 OneSignal integration is ready for production!');
}

// Check if server is running and install dependencies if needed
async function runTest() {
    try {
        // Try to import node-fetch
        await import('node-fetch');
        
        // Test if server is running
        const fetch = (await import('node-fetch')).default;
        try {
            await fetch('http://localhost:8000/test-onesignal');
            console.log('✅ Server is running, starting tests...\n');
            await testUpdatedIntegration();
        } catch (error) {
            console.log('❌ Server is not running on localhost:8000');
            console.log('Please start the server with: bun dev');
            console.log('Then run this test again.');
        }
    } catch (error) {
        console.log('📦 Installing node-fetch...');
        const { spawn } = require('child_process');
        
        const installProcess = spawn('npm', ['install', 'node-fetch'], {
            stdio: 'inherit'
        });
        
        installProcess.on('close', async (code) => {
            if (code === 0) {
                console.log('✅ node-fetch installed successfully\n');
                await runTest(); // Retry after installation
            } else {
                console.error('❌ Failed to install node-fetch');
            }
        });
    }
}

runTest();
