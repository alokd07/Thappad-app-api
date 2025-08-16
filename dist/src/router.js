"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const client_1 = require("@libsql/client");
const libsql_1 = require("drizzle-orm/libsql");
const schema_1 = require("./schema");
const drizzle_orm_1 = require("drizzle-orm");
const pushNotificationService_1 = __importDefault(require("./pushNotificationService"));
const router = express_1.default.Router();
// Database connection helper 
const getDbConnection = () => {
    const client = (0, client_1.createClient)({
        url: process.env.TURSO_DATABASE_URL,
        authToken: process.env.TURSO_AUTH_TOKEN,
    });
    return (0, libsql_1.drizzle)(client);
};
// Register a new user
router.post('/register', async (req, res) => {
    const { name, email, password, expoPushToken } = req.body;
    if (!name || !email || !password) {
        return res.status(400).json({
            success: false,
            message: 'Missing required fields: name, email, password'
        });
    }
    try {
        const db = getDbConnection();
        // Check if user already exists
        const existingUser = await db.select().from(schema_1.users).where((0, drizzle_orm_1.eq)(schema_1.users.email, email)).limit(1);
        if (existingUser.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'User with this email already exists'
            });
        }
        // Create new user
        const newUser = await db.insert(schema_1.users).values({
            name,
            email,
            password, // In production, hash this password!
            expoPushToken: expoPushToken || null, // Now stores OneSignal player ID or external user ID
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        }).returning();
        // If push token provided, save device info (now OneSignal token)
        if (expoPushToken && pushNotificationService_1.default.validateOneSignalToken(expoPushToken)) {
            await db.insert(schema_1.userDevices).values({
                userId: newUser[0].id,
                expoPushToken, // Now stores OneSignal player ID
                deviceInfo: JSON.stringify({ platform: 'OneSignal' }),
                isActive: 1,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            });
        }
        const { password: _, ...userWithoutPassword } = newUser[0];
        res.status(201).json({
            success: true,
            message: 'User registered successfully',
            data: userWithoutPassword
        });
    }
    catch (err) {
        console.error('Registration error:', err);
        res.status(500).json({
            success: false,
            message: 'Error registering user',
            error: err
        });
    }
});
// Login user
router.post('/login', async (req, res) => {
    const { email, password, expoPushToken } = req.body;
    if (!email || !password) {
        return res.status(400).json({
            success: false,
            message: 'Missing email or password'
        });
    }
    try {
        const db = getDbConnection();
        const user = await db.select().from(schema_1.users)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.users.email, email), (0, drizzle_orm_1.eq)(schema_1.users.password, password)))
            .limit(1);
        if (user.length === 0) {
            return res.status(401).json({
                success: false,
                message: 'Invalid email or password'
            });
        }
        // Update user's push token if provided (now OneSignal token)
        if (expoPushToken && pushNotificationService_1.default.validateOneSignalToken(expoPushToken)) {
            await db.update(schema_1.users)
                .set({
                expoPushToken, // Now stores OneSignal player ID or external user ID
                updatedAt: new Date().toISOString()
            })
                .where((0, drizzle_orm_1.eq)(schema_1.users.id, user[0].id));
            // Update or create device record
            const existingDevice = await db.select().from(schema_1.userDevices)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.userDevices.userId, user[0].id), (0, drizzle_orm_1.eq)(schema_1.userDevices.expoPushToken, expoPushToken)))
                .limit(1);
            if (existingDevice.length === 0) {
                await db.insert(schema_1.userDevices).values({
                    userId: user[0].id,
                    expoPushToken, // Now stores OneSignal player ID
                    deviceInfo: JSON.stringify({ lastLogin: new Date().toISOString(), platform: 'OneSignal' }),
                    isActive: 1,
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                });
            }
            else {
                await db.update(schema_1.userDevices)
                    .set({
                    isActive: 1,
                    updatedAt: new Date().toISOString()
                })
                    .where((0, drizzle_orm_1.eq)(schema_1.userDevices.id, existingDevice[0].id));
            }
        }
        const { password: _, ...userWithoutPassword } = user[0];
        res.status(200).json({
            success: true,
            message: 'Login successful',
            data: { ...userWithoutPassword, expoPushToken }
        });
    }
    catch (err) {
        console.error('Login error:', err);
        res.status(500).json({
            success: false,
            message: 'Error logging in',
            error: err
        });
    }
});
// Send Thappad
router.post('/send-thappad', async (req, res) => {
    const { senderId, receiverId, title, message, type, imageUrl } = req.body;
    if (!senderId || !receiverId || !title || !type) {
        return res.status(400).json({
            success: false,
            message: 'Missing required fields: senderId, receiverId, title, type'
        });
    }
    if (!['slap', 'leg', 'mukka', 'love', 'xoxo'].includes(type)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid thappad type. Must be: slap, leg, mukka, love, or xoxo'
        });
    }
    try {
        const db = getDbConnection();
        // Verify sender and receiver exist
        const [sender, receiver] = await Promise.all([
            db.select().from(schema_1.users).where((0, drizzle_orm_1.eq)(schema_1.users.id, senderId)).limit(1),
            db.select().from(schema_1.users).where((0, drizzle_orm_1.eq)(schema_1.users.id, receiverId)).limit(1)
        ]);
        if (sender.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Sender not found'
            });
        }
        if (receiver.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Receiver not found'
            });
        }
        // Check if users are friends
        const friendship = await db.select().from(schema_1.friends)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.or)((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, senderId), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, receiverId)), (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, receiverId), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, senderId))), (0, drizzle_orm_1.eq)(schema_1.friends.status, 'accepted')))
            .limit(1);
        if (friendship.length === 0) {
            return res.status(403).json({
                success: false,
                message: 'You can only send thappads to your friends. Please send a friend request first.'
            });
        }
        // Create thappad record
        const newThappad = await db.insert(schema_1.thappads).values({
            senderId,
            receiverId,
            title,
            message: message || '',
            type,
            status: 'sent',
            createdAt: new Date().toISOString()
        }).returning();
        // Create notification record
        await db.insert(schema_1.notifications).values({
            userId: receiverId,
            title: `${sender[0].name} sent you: ${title}`,
            body: message || `${title} from ${sender[0].name}`,
            data: JSON.stringify({
                thappadId: newThappad[0].id,
                senderId,
                senderName: sender[0].name,
                type: 'thappad',
                title,
                message,
                imageUrl: imageUrl || null
            }),
            type: 'thappad',
            isRead: 0,
            createdAt: new Date().toISOString()
        });
        // Send push notification if receiver has a push token
        let notificationSent = false;
        if (receiver[0].expoPushToken) {
            notificationSent = await pushNotificationService_1.default.sendCustomThappadNotification(receiver[0].expoPushToken, sender[0].name, title, message || `${title} from ${sender[0].name}`, newThappad[0].id, senderId);
        }
        res.status(200).json({
            success: true,
            message: 'Thappad sent successfully',
            data: {
                thappad: newThappad[0],
                notificationSent,
                receiverName: receiver[0].name
            }
        });
    }
    catch (err) {
        console.error('Send thappad error:', err);
        res.status(500).json({
            success: false,
            message: 'Error sending thappad',
            error: err
        });
    }
});
// Get user's thappads (sent and received)
router.get('/thappads/:userId', async (req, res) => {
    const { userId } = req.params;
    const { type = 'all', limit = '20', offset = '0' } = req.query;
    try {
        const db = getDbConnection();
        const userIdInt = parseInt(userId);
        let thappadResults;
        if (type === 'received') {
            thappadResults = await db.select({
                id: schema_1.thappads.id,
                title: schema_1.thappads.title,
                message: schema_1.thappads.message,
                type: schema_1.thappads.type,
                status: schema_1.thappads.status,
                createdAt: schema_1.thappads.createdAt,
                senderId: schema_1.thappads.senderId,
                receiverId: schema_1.thappads.receiverId
            })
                .from(schema_1.thappads)
                .where((0, drizzle_orm_1.eq)(schema_1.thappads.receiverId, userIdInt))
                .orderBy((0, drizzle_orm_1.desc)(schema_1.thappads.createdAt))
                .limit(parseInt(limit))
                .offset(parseInt(offset));
        }
        else if (type === 'sent') {
            thappadResults = await db.select({
                id: schema_1.thappads.id,
                title: schema_1.thappads.title,
                message: schema_1.thappads.message,
                type: schema_1.thappads.type,
                status: schema_1.thappads.status,
                createdAt: schema_1.thappads.createdAt,
                senderId: schema_1.thappads.senderId,
                receiverId: schema_1.thappads.receiverId
            })
                .from(schema_1.thappads)
                .where((0, drizzle_orm_1.eq)(schema_1.thappads.senderId, userIdInt))
                .orderBy((0, drizzle_orm_1.desc)(schema_1.thappads.createdAt))
                .limit(parseInt(limit))
                .offset(parseInt(offset));
        }
        else {
            thappadResults = await db.select({
                id: schema_1.thappads.id,
                title: schema_1.thappads.title,
                message: schema_1.thappads.message,
                type: schema_1.thappads.type,
                status: schema_1.thappads.status,
                createdAt: schema_1.thappads.createdAt,
                senderId: schema_1.thappads.senderId,
                receiverId: schema_1.thappads.receiverId
            })
                .from(schema_1.thappads)
                .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.thappads.senderId, userIdInt), (0, drizzle_orm_1.eq)(schema_1.thappads.receiverId, userIdInt)))
                .orderBy((0, drizzle_orm_1.desc)(schema_1.thappads.createdAt))
                .limit(parseInt(limit))
                .offset(parseInt(offset));
        }
        // Get sender info for each thappad
        const enrichedResults = await Promise.all(thappadResults.map(async (thappad) => {
            const senderInfo = await db.select({
                id: schema_1.users.id,
                name: schema_1.users.name,
                email: schema_1.users.email
            })
                .from(schema_1.users)
                .where((0, drizzle_orm_1.eq)(schema_1.users.id, thappad.senderId))
                .limit(1);
            return {
                ...thappad,
                sender: senderInfo[0] || null
            };
        }));
        res.status(200).json({
            success: true,
            data: enrichedResults
        });
    }
    catch (err) {
        console.error('Get thappads error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching thappads',
            error: err
        });
    }
});
// Get user's notifications
router.get('/notifications/:userId', async (req, res) => {
    const { userId } = req.params;
    const { unreadOnly = 'false', limit = '20', offset = '0' } = req.query;
    try {
        const db = getDbConnection();
        const userIdInt = parseInt(userId);
        let result;
        if (unreadOnly === 'true') {
            result = await db.select().from(schema_1.notifications)
                .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.notifications.userId, userIdInt), (0, drizzle_orm_1.eq)(schema_1.notifications.isRead, 0)))
                .orderBy((0, drizzle_orm_1.desc)(schema_1.notifications.createdAt))
                .limit(parseInt(limit))
                .offset(parseInt(offset));
        }
        else {
            result = await db.select().from(schema_1.notifications)
                .where((0, drizzle_orm_1.eq)(schema_1.notifications.userId, userIdInt))
                .orderBy((0, drizzle_orm_1.desc)(schema_1.notifications.createdAt))
                .limit(parseInt(limit))
                .offset(parseInt(offset));
        }
        res.status(200).json({
            success: true,
            data: result
        });
    }
    catch (err) {
        console.error('Get notifications error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching notifications',
            error: err
        });
    }
});
// Mark notification as read
router.put('/notifications/:notificationId/read', async (req, res) => {
    const { notificationId } = req.params;
    try {
        const db = getDbConnection();
        await db.update(schema_1.notifications)
            .set({ isRead: 1 })
            .where((0, drizzle_orm_1.eq)(schema_1.notifications.id, parseInt(notificationId)));
        res.status(200).json({
            success: true,
            message: 'Notification marked as read'
        });
    }
    catch (err) {
        console.error('Mark notification read error:', err);
        res.status(500).json({
            success: false,
            message: 'Error marking notification as read',
            error: err
        });
    }
});
// Update user's push token
router.put('/users/:userId/push-token', async (req, res) => {
    const { userId } = req.params;
    const { expoPushToken } = req.body;
    if (!expoPushToken) {
        return res.status(400).json({
            success: false,
            message: 'Missing push token'
        });
    }
    if (!pushNotificationService_1.default.validateOneSignalToken(expoPushToken)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid OneSignal token format'
        });
    }
    try {
        const db = getDbConnection();
        // Update user's push token (now OneSignal token)
        await db.update(schema_1.users)
            .set({
            expoPushToken, // Now stores OneSignal player ID or external user ID
            updatedAt: new Date().toISOString()
        })
            .where((0, drizzle_orm_1.eq)(schema_1.users.id, parseInt(userId)));
        // Update or create device record
        const existingDevice = await db.select().from(schema_1.userDevices)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.userDevices.userId, parseInt(userId)), (0, drizzle_orm_1.eq)(schema_1.userDevices.expoPushToken, expoPushToken)))
            .limit(1);
        if (existingDevice.length === 0) {
            await db.insert(schema_1.userDevices).values({
                userId: parseInt(userId),
                expoPushToken, // Now stores OneSignal player ID
                deviceInfo: JSON.stringify({ updatedAt: new Date().toISOString(), platform: 'OneSignal' }),
                isActive: 1,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            });
        }
        else {
            await db.update(schema_1.userDevices)
                .set({
                isActive: 1,
                updatedAt: new Date().toISOString()
            })
                .where((0, drizzle_orm_1.eq)(schema_1.userDevices.id, existingDevice[0].id));
        }
        res.status(200).json({
            success: true,
            message: 'Push token updated successfully'
        });
    }
    catch (err) {
        console.error('Update push token error:', err);
        res.status(500).json({
            success: false,
            message: 'Error updating push token',
            error: err
        });
    }
});
// Send custom notification (admin/testing)
router.post('/send-notification', async (req, res) => {
    const { expoPushToken, title, body, data } = req.body;
    if (!expoPushToken || !title || !body) {
        return res.status(400).json({
            success: false,
            message: 'Missing required fields: expoPushToken, title, body'
        });
    }
    if (!pushNotificationService_1.default.validateOneSignalToken(expoPushToken)) {
        return res.status(400).json({
            success: false,
            message: 'Invalid OneSignal token format'
        });
    }
    try {
        const success = await pushNotificationService_1.default.sendNotification({
            externalUserId: expoPushToken, // Try as external user ID first
            title,
            body,
            data: data || {}
        });
        if (success) {
            res.status(200).json({
                success: true,
                message: 'Notification sent successfully'
            });
        }
        else {
            res.status(500).json({
                success: false,
                message: 'Failed to send notification'
            });
        }
    }
    catch (error) {
        console.error('Send notification error:', error);
        res.status(500).json({
            success: false,
            message: 'Error sending notification',
            error
        });
    }
});
// Get all users (for finding friends)
router.get('/users', async (req, res) => {
    const { search, excludeId } = req.query;
    try {
        const db = getDbConnection();
        let result;
        if (excludeId) {
            const excludeIdInt = parseInt(excludeId);
            result = await db.select({
                id: schema_1.users.id,
                name: schema_1.users.name,
                email: schema_1.users.email,
                createdAt: schema_1.users.createdAt
            })
                .from(schema_1.users)
                .where((0, drizzle_orm_1.ne)(schema_1.users.id, excludeIdInt))
                .limit(50);
        }
        else {
            result = await db.select({
                id: schema_1.users.id,
                name: schema_1.users.name,
                email: schema_1.users.email,
                createdAt: schema_1.users.createdAt
            })
                .from(schema_1.users)
                .limit(50);
        }
        // Simple search filter
        if (search) {
            const searchTerm = search.toLowerCase();
            result = result.filter(user => user.name.toLowerCase().includes(searchTerm) ||
                user.email.toLowerCase().includes(searchTerm));
        }
        res.status(200).json({
            success: true,
            data: result
        });
    }
    catch (err) {
        console.error('Get users error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching users',
            error: err
        });
    }
});
// Get notifications for a user
router.get('/api/notifications/:userId', async (req, res) => {
    try {
        const userId = parseInt(req.params.userId);
        if (isNaN(userId)) {
            return res.status(400).json({ error: 'Invalid user ID' });
        }
        const db = getDbConnection();
        // Get notifications where the user is the receiver
        const notifications = await db
            .select({
            id: schema_1.thappads.id,
            title: schema_1.thappads.title,
            message: schema_1.thappads.message,
            type: schema_1.thappads.type,
            senderName: schema_1.users.name,
            createdAt: schema_1.thappads.createdAt,
        })
            .from(schema_1.thappads)
            .leftJoin(schema_1.users, (0, drizzle_orm_1.eq)(schema_1.thappads.senderId, schema_1.users.id))
            .where((0, drizzle_orm_1.eq)(schema_1.thappads.receiverId, userId))
            .orderBy((0, drizzle_orm_1.desc)(schema_1.thappads.createdAt));
        console.log('Fetched notifications:', notifications);
        return res.json(notifications);
    }
    catch (error) {
        console.error('Error fetching notifications:', error);
        return res.status(500).json({ error: 'Failed to fetch notifications' });
    }
});
// Mark notification as read
router.put('/api/notifications/:notificationId/read', async (req, res) => {
    try {
        const notificationId = parseInt(req.params.notificationId);
        if (isNaN(notificationId)) {
            return res.status(400).json({ error: 'Invalid notification ID' });
        }
        // For now, just return success since we don't have a read status in the database
        // In a real app, you would update a 'read' column in the thappads table
        return res.json({ success: true, message: 'Notification marked as read' });
    }
    catch (error) {
        console.error('Error marking notification as read:', error);
        return res.status(500).json({ error: 'Failed to mark notification as read' });
    }
});
// Delete notification
router.delete('/api/notifications/:notificationId', async (req, res) => {
    try {
        const notificationId = parseInt(req.params.notificationId);
        if (isNaN(notificationId)) {
            return res.status(400).json({ error: 'Invalid notification ID' });
        }
        const db = getDbConnection();
        // Delete the thappad record
        await db.delete(schema_1.thappads).where((0, drizzle_orm_1.eq)(schema_1.thappads.id, notificationId));
        return res.json({ success: true, message: 'Notification deleted successfully' });
    }
    catch (error) {
        console.error('Error deleting notification:', error);
        return res.status(500).json({ error: 'Failed to delete notification' });
    }
});
// Friend Management Endpoints
// Send friend request
router.post('/friends/request', async (req, res) => {
    const { userId, friendId } = req.body;
    if (!userId || !friendId) {
        return res.status(400).json({
            success: false,
            message: 'Missing userId or friendId'
        });
    }
    if (userId === friendId) {
        return res.status(400).json({
            success: false,
            message: 'Cannot send friend request to yourself'
        });
    }
    try {
        const db = getDbConnection();
        // Check if friend request already exists
        const existingRequest = await db.select().from(schema_1.friends)
            .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, userId), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, friendId)), (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, friendId), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, userId))))
            .limit(1);
        if (existingRequest.length > 0) {
            return res.status(409).json({
                success: false,
                message: 'Friend request already exists or users are already friends'
            });
        }
        // Verify both users exist
        const [user, friend] = await Promise.all([
            db.select().from(schema_1.users).where((0, drizzle_orm_1.eq)(schema_1.users.id, userId)).limit(1),
            db.select().from(schema_1.users).where((0, drizzle_orm_1.eq)(schema_1.users.id, friendId)).limit(1)
        ]);
        if (user.length === 0 || friend.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'User not found'
            });
        }
        // Create friend request
        await db.insert(schema_1.friends).values({
            userId,
            friendId,
            status: 'pending',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        });
        // Create notification for the friend
        await db.insert(schema_1.notifications).values({
            userId: friendId,
            title: 'Friend Request',
            body: `${user[0].name} sent you a friend request`,
            data: JSON.stringify({
                type: 'friend_request',
                userId,
                userName: user[0].name
            }),
            type: 'system',
            isRead: 0,
            createdAt: new Date().toISOString()
        });
        // Send push notification if friend has a push token (OneSignal)
        if (friend[0].expoPushToken) {
            await pushNotificationService_1.default.sendNotification({
                externalUserId: friend[0].expoPushToken, // Try as external user ID first
                title: 'Friend Request',
                body: `${user[0].name} sent you a friend request`,
                data: {
                    type: 'friend_request',
                    userId: userId.toString(),
                    userName: user[0].name
                }
            });
        }
        res.status(200).json({
            success: true,
            message: 'Friend request sent successfully'
        });
    }
    catch (err) {
        console.error('Send friend request error:', err);
        res.status(500).json({
            success: false,
            message: 'Error sending friend request',
            error: err
        });
    }
});
// Accept friend request
router.post('/friends/accept', async (req, res) => {
    const { requestId } = req.body;
    if (!requestId) {
        return res.status(400).json({
            success: false,
            message: 'Missing requestId'
        });
    }
    try {
        const db = getDbConnection();
        // Get the friend request
        const request = await db.select().from(schema_1.friends)
            .where((0, drizzle_orm_1.eq)(schema_1.friends.id, requestId))
            .limit(1);
        if (request.length === 0) {
            return res.status(404).json({
                success: false,
                message: 'Friend request not found'
            });
        }
        if (request[0].status !== 'pending') {
            return res.status(400).json({
                success: false,
                message: 'Friend request is not pending'
            });
        }
        // Update the request status
        await db.update(schema_1.friends)
            .set({
            status: 'accepted',
            updatedAt: new Date().toISOString()
        })
            .where((0, drizzle_orm_1.eq)(schema_1.friends.id, requestId));
        res.status(200).json({
            success: true,
            message: 'Friend request accepted'
        });
    }
    catch (err) {
        console.error('Accept friend request error:', err);
        res.status(500).json({
            success: false,
            message: 'Error accepting friend request',
            error: err
        });
    }
});
// Get user's friends
router.get('/friends/:userId', async (req, res) => {
    const { userId } = req.params;
    try {
        const db = getDbConnection();
        const userIdInt = parseInt(userId);
        // Get all accepted friendships where user is either the requester or recipient
        const friendships = await db.select({
            id: schema_1.friends.id,
            userId: schema_1.friends.userId,
            friendId: schema_1.friends.friendId,
            status: schema_1.friends.status,
            createdAt: schema_1.friends.createdAt
        })
            .from(schema_1.friends)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.or)((0, drizzle_orm_1.eq)(schema_1.friends.userId, userIdInt), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, userIdInt)), (0, drizzle_orm_1.eq)(schema_1.friends.status, 'accepted')));
        // Get friend details
        const friendDetails = await Promise.all(friendships.map(async (friendship) => {
            const friendUserId = friendship.userId === userIdInt ? friendship.friendId : friendship.userId;
            const friendUser = await db.select({
                id: schema_1.users.id,
                name: schema_1.users.name,
                email: schema_1.users.email,
                createdAt: schema_1.users.createdAt
            })
                .from(schema_1.users)
                .where((0, drizzle_orm_1.eq)(schema_1.users.id, friendUserId))
                .limit(1);
            return friendUser[0];
        }));
        res.status(200).json({
            success: true,
            data: friendDetails
        });
    }
    catch (err) {
        console.error('Get friends error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching friends',
            error: err
        });
    }
});
// Get pending friend requests
router.get('/friends/requests/:userId', async (req, res) => {
    const { userId } = req.params;
    try {
        const db = getDbConnection();
        const userIdInt = parseInt(userId);
        // Get pending requests where user is the recipient
        const requests = await db.select({
            id: schema_1.friends.id,
            userId: schema_1.friends.userId,
            friendId: schema_1.friends.friendId,
            status: schema_1.friends.status,
            createdAt: schema_1.friends.createdAt
        })
            .from(schema_1.friends)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.friendId, userIdInt), (0, drizzle_orm_1.eq)(schema_1.friends.status, 'pending')));
        // Get requester details
        const requestDetails = await Promise.all(requests.map(async (request) => {
            const requesterUser = await db.select({
                id: schema_1.users.id,
                name: schema_1.users.name,
                email: schema_1.users.email,
                createdAt: schema_1.users.createdAt
            })
                .from(schema_1.users)
                .where((0, drizzle_orm_1.eq)(schema_1.users.id, request.userId))
                .limit(1);
            return {
                requestId: request.id,
                requester: requesterUser[0],
                createdAt: request.createdAt
            };
        }));
        res.status(200).json({
            success: true,
            data: requestDetails
        });
    }
    catch (err) {
        console.error('Get friend requests error:', err);
        res.status(500).json({
            success: false,
            message: 'Error fetching friend requests',
            error: err
        });
    }
});
// Remove friend
router.delete('/friends/:userId/:friendId', async (req, res) => {
    const { userId, friendId } = req.params;
    try {
        const db = getDbConnection();
        const userIdInt = parseInt(userId);
        const friendIdInt = parseInt(friendId);
        // Remove friendship (both directions)
        await db.delete(schema_1.friends)
            .where((0, drizzle_orm_1.or)((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, userIdInt), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, friendIdInt)), (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, friendIdInt), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, userIdInt))));
        res.status(200).json({
            success: true,
            message: 'Friend removed successfully'
        });
    }
    catch (err) {
        console.error('Remove friend error:', err);
        res.status(500).json({
            success: false,
            message: 'Error removing friend',
            error: err
        });
    }
});
// Check if users are friends
router.get('/friends/check/:userId/:friendId', async (req, res) => {
    const { userId, friendId } = req.params;
    try {
        const db = getDbConnection();
        const userIdInt = parseInt(userId);
        const friendIdInt = parseInt(friendId);
        const friendship = await db.select().from(schema_1.friends)
            .where((0, drizzle_orm_1.and)((0, drizzle_orm_1.or)((0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, userIdInt), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, friendIdInt)), (0, drizzle_orm_1.and)((0, drizzle_orm_1.eq)(schema_1.friends.userId, friendIdInt), (0, drizzle_orm_1.eq)(schema_1.friends.friendId, userIdInt))), (0, drizzle_orm_1.eq)(schema_1.friends.status, 'accepted')))
            .limit(1);
        res.status(200).json({
            success: true,
            areFriends: friendship.length > 0
        });
    }
    catch (err) {
        console.error('Check friendship error:', err);
        res.status(500).json({
            success: false,
            message: 'Error checking friendship',
            error: err
        });
    }
});
exports.default = router;
