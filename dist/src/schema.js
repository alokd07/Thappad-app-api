"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.friends = exports.userDevices = exports.notifications = exports.thappads = exports.users = exports.orders = exports.categories = exports.items = void 0;
const sqlite_core_1 = require("drizzle-orm/sqlite-core");
exports.items = (0, sqlite_core_1.sqliteTable)('items', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    title: (0, sqlite_core_1.text)('title').notNull(),
    price: (0, sqlite_core_1.real)('price').notNull(),
    date: (0, sqlite_core_1.text)('date').notNull(),
});
exports.categories = (0, sqlite_core_1.sqliteTable)('categories', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    name: (0, sqlite_core_1.text)('name').notNull(),
    description: (0, sqlite_core_1.text)('description').notNull(),
});
exports.orders = (0, sqlite_core_1.sqliteTable)('orders', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    itemId: (0, sqlite_core_1.integer)('itemId').notNull(),
    quantity: (0, sqlite_core_1.integer)('quantity').notNull(),
    totalPrice: (0, sqlite_core_1.real)('totalPrice').notNull(),
    orderDate: (0, sqlite_core_1.text)('orderDate').notNull(),
});
exports.users = (0, sqlite_core_1.sqliteTable)('users', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    name: (0, sqlite_core_1.text)('name').notNull(),
    email: (0, sqlite_core_1.text)('email').notNull().unique(),
    password: (0, sqlite_core_1.text)('password').notNull(),
    expoPushToken: (0, sqlite_core_1.text)('expoPushToken'),
    createdAt: (0, sqlite_core_1.text)('createdAt').notNull(),
    updatedAt: (0, sqlite_core_1.text)('updatedAt').notNull(),
});
exports.thappads = (0, sqlite_core_1.sqliteTable)('thappads', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    senderId: (0, sqlite_core_1.integer)('senderId').notNull().references(() => exports.users.id),
    receiverId: (0, sqlite_core_1.integer)('receiverId').notNull().references(() => exports.users.id),
    title: (0, sqlite_core_1.text)('title').notNull(),
    message: (0, sqlite_core_1.text)('message'),
    type: (0, sqlite_core_1.text)('type').notNull(), // 'slap', 'leg', 'mukka', 'love'
    status: (0, sqlite_core_1.text)('status').notNull(),
    createdAt: (0, sqlite_core_1.text)('createdAt').notNull(),
});
exports.notifications = (0, sqlite_core_1.sqliteTable)('notifications', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    userId: (0, sqlite_core_1.integer)('userId').notNull().references(() => exports.users.id),
    title: (0, sqlite_core_1.text)('title').notNull(),
    body: (0, sqlite_core_1.text)('body').notNull(),
    data: (0, sqlite_core_1.text)('data'), // JSON string for additional data
    type: (0, sqlite_core_1.text)('type').notNull(), // 'thappad', 'system', 'reminder'
    isRead: (0, sqlite_core_1.integer)('isRead').notNull(),
    createdAt: (0, sqlite_core_1.text)('createdAt').notNull(),
});
exports.userDevices = (0, sqlite_core_1.sqliteTable)('userDevices', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    userId: (0, sqlite_core_1.integer)('userId').notNull().references(() => exports.users.id),
    expoPushToken: (0, sqlite_core_1.text)('expoPushToken').notNull(),
    deviceInfo: (0, sqlite_core_1.text)('deviceInfo'), // JSON string for device details
    isActive: (0, sqlite_core_1.integer)('isActive').notNull(),
    createdAt: (0, sqlite_core_1.text)('createdAt').notNull(),
    updatedAt: (0, sqlite_core_1.text)('updatedAt').notNull(),
});
exports.friends = (0, sqlite_core_1.sqliteTable)('friends', {
    id: (0, sqlite_core_1.integer)('id').primaryKey({ autoIncrement: true }),
    userId: (0, sqlite_core_1.integer)('userId').notNull().references(() => exports.users.id),
    friendId: (0, sqlite_core_1.integer)('friendId').notNull().references(() => exports.users.id),
    status: (0, sqlite_core_1.text)('status').notNull(), // 'pending', 'accepted', 'blocked'
    createdAt: (0, sqlite_core_1.text)('createdAt').notNull(),
    updatedAt: (0, sqlite_core_1.text)('updatedAt').notNull(),
});
