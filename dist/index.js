"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = __importDefault(require("express"));
const cors_1 = __importDefault(require("cors"));
const dotenv_1 = __importDefault(require("dotenv"));
const libsql_1 = require("drizzle-orm/libsql");
const client_1 = require("@libsql/client");
const schema_1 = require("./src/schema");
const router_1 = __importDefault(require("./src/router"));
dotenv_1.default.config();
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use((0, cors_1.default)());
// Connect to Turso
const client = (0, client_1.createClient)({
    url: process.env.TURSO_DATABASE_URL,
    authToken: process.env.TURSO_AUTH_TOKEN,
});
const db = (0, libsql_1.drizzle)(client);
// Initialize the database tables
const initializeDatabase = async () => {
    try {
        // Create tables if they don't exist
        await client.execute(`
      CREATE TABLE IF NOT EXISTS items (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        price REAL NOT NULL,
        date TEXT NOT NULL
      );
    `);
        await client.execute(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL,
        expoPushToken TEXT,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
    `);
        await client.execute(`
      CREATE TABLE IF NOT EXISTS thappads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        senderId INTEGER NOT NULL,
        receiverId INTEGER NOT NULL,
        title TEXT NOT NULL,
        message TEXT,
        type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'sent',
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (senderId) REFERENCES users (id),
        FOREIGN KEY (receiverId) REFERENCES users (id)
      );
    `);
        await client.execute(`
      CREATE TABLE IF NOT EXISTS notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL,
        title TEXT NOT NULL,
        body TEXT NOT NULL,
        data TEXT,
        type TEXT NOT NULL,
        isRead INTEGER NOT NULL DEFAULT 0,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (userId) REFERENCES users (id)
      );
    `);
        await client.execute(`
      CREATE TABLE IF NOT EXISTS userDevices (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL,
        expoPushToken TEXT NOT NULL,
        deviceInfo TEXT,
        isActive INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (userId) REFERENCES users (id)
      );
    `);
        await client.execute(`
      CREATE TABLE IF NOT EXISTS friends (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER NOT NULL,
        friendId INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        createdAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updatedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (userId) REFERENCES users (id),
        FOREIGN KEY (friendId) REFERENCES users (id)
      );
    `);
        console.log('All tables are ready');
    }
    catch (error) {
        console.error('Database initialization error:', error);
        throw error;
    }
};
// Initialize database on startup
initializeDatabase().catch(console.error);
// Root route
app.get('/', (req, res) => {
    res.json({
        message: 'Welcome to the Thappad API!',
        status: 'running',
        timestamp: new Date().toISOString()
    });
});
// Use the router for API routes
app.use('/api', router_1.default);
// Legacy routes (consider moving these to router)
app.post('/save', async (req, res) => {
    const { title, price } = req.body;
    if (!title || !price) {
        return res.status(400).json({ message: 'Missing title or price' });
    }
    const date = new Date().toISOString().split('T')[0];
    try {
        const inserted = await db.insert(schema_1.items).values({ title, price, date }).returning();
        res.status(200).json(inserted[0]);
    }
    catch (err) {
        console.error('Error saving item:', err);
        res.status(500).json({ message: 'Error saving item', error: err });
    }
});
app.get('/items', async (req, res) => {
    try {
        const allItems = await db.select().from(schema_1.items);
        res.status(200).json(allItems);
    }
    catch (err) {
        console.error('Error fetching items:', err);
        res.status(500).json({ message: 'Error fetching items', error: err });
    }
});
// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Unhandled error:', err);
    res.status(500).json({
        message: 'Internal server error',
        error: process.env.NODE_ENV === 'development' ? err.message : undefined
    });
});
// 404 handler
app.use('*', (req, res) => {
    console.log('404 Not Found:', req.originalUrl);
    res.status(404).json({ message: 'Route not found' });
});
// Export app for Vercel
exports.default = app;
// Start server only if not in serverless environment
if (require.main === module) {
    const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
    app.listen(PORT, '0.0.0.0', () => {
        console.log(`Server is running at http://localhost:${PORT}`);
    });
}
