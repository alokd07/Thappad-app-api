import express, { Request, Response } from "express";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { users, thappads, notifications, userDevices, friends } from "./schema";
import { eq, and, desc, or, ne, isNotNull } from "drizzle-orm";
import {
  sendNotificationToExternalId,
  sendNotificationToMultipleExternalIds,
} from "./onesignalClient";

const router = express.Router();

// Database connection helper
const getDbConnection = () => {
  const client = createClient({
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN!,
  });
  return drizzle(client);
};

// REGISTER
router.post("/register", async (req: Request, res: Response) => {
  const { name, email, password, oneSignalPlayerId } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({
      success: false,
      message: "Missing required fields: name, email, password",
    });
  }

  try {
    const db = getDbConnection();

    // Check if user already exists
    const existingUser = await db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .limit(1);
    if (existingUser.length > 0) {
      return res.status(409).json({
        success: false,
        message: "User with this email already exists",
      });
    }

    // Create new user
    const newUser = await db
      .insert(users)
      .values({
        name,
        email,
        password,
        oneSignalPlayerId: oneSignalPlayerId || null,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      })
      .returning();

    console.log(
      `📝 User ${newUser[0].id} registered with OneSignal player ID: ${oneSignalPlayerId}`
    );
    console.log(`📱 Client should call: OneSignal.login("${newUser[0].id}")`);

    res.status(201).json({
      success: true,
      message: "User registered successfully",
      data: newUser[0],
    });
  } catch (err) {
    console.error("Registration error:", err);
    res.status(500).json({
      success: false,
      message: "Error registering user",
      error: err,
    });
  }
});

// LOGIN
router.post("/login", async (req: Request, res: Response) => {
  const { email, password, oneSignalPlayerId } = req.body;

  if (!email || !password) {
    return res.status(400).json({
      success: false,
      message: "Missing email or password",
    });
  }

  try {
    const db = getDbConnection();

    const user = await db
      .select()
      .from(users)
      .where(and(eq(users.email, email), eq(users.password, password)))
      .limit(1);

    if (user.length === 0) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    const updateData: any = { updatedAt: new Date().toISOString() };

    if (oneSignalPlayerId) {
      updateData.oneSignalPlayerId = oneSignalPlayerId;

      const existingDevice = await db
        .select()
        .from(userDevices)
        .where(eq(userDevices.userId, user[0].id))
        .limit(1);

      if (existingDevice.length === 0) {
        await db.insert(userDevices).values({
          userId: user[0].id,
          expoPushToken: oneSignalPlayerId,
          deviceInfo: JSON.stringify({
            platform: "OneSignal",
            lastLogin: new Date().toISOString(),
            externalUserId: user[0].id.toString(),
          }),
          isActive: 1,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      } else {
        await db
          .update(userDevices)
          .set({
            expoPushToken: oneSignalPlayerId,
            isActive: 1,
            updatedAt: new Date().toISOString(),
          })
          .where(eq(userDevices.id, existingDevice[0].id));
      }

      console.log(
        `🔄 User ${user[0].id} login - OneSignal player ID updated: ${oneSignalPlayerId}`
      );
    }

    await db.update(users).set(updateData).where(eq(users.id, user[0].id));

    const { password: _, ...userWithoutPassword } = user[0];
    res.status(200).json({
      success: true,
      message: "Login successful",
      data: {
        ...userWithoutPassword,
        oneSignalExternalUserId: user[0].id.toString(),
        oneSignalInstructions:
          "Call OneSignal.login(userId) on the client after login to link external user ID",
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    res.status(500).json({
      success: false,
      message: "Error logging in",
      error: err,
    });
  }
});

// Send Thappad
router.post("/send-thappad", async (req: Request, res: Response) => {
  const { senderId, receiverId, title, message, type, imageUrl } = req.body;

  console.log(req.body);

  if (!senderId || !receiverId || !title || !type) {
    return res.status(400).json({
      success: false,
      message: "Missing required fields: senderId, receiverId, title, type",
    });
    ``;
  }

  if (!["thappad", "laat", "ghoosa", "love", "romance"].includes(type)) {
    return res.status(400).json({
      success: false,
      message: "Invalid thappad type. Must be: thappad, laat, ghoosa, love, or romance",
    });
  }

  try {
    const db = getDbConnection();

    // Verify sender and receiver exist
    const [sender, receiver] = await Promise.all([
      db.select().from(users).where(eq(users.id, senderId)).limit(1),
      db.select().from(users).where(eq(users.id, receiverId)).limit(1),
    ]);

    if (sender.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Sender not found",
      });
    }

    if (receiver.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Receiver not found",
      });
    }

    // Check if users are friends
    const friendship = await db
      .select()
      .from(friends)
      .where(
        and(
          or(
            and(eq(friends.userId, senderId), eq(friends.friendId, receiverId)),
            and(eq(friends.userId, receiverId), eq(friends.friendId, senderId))
          ),
          eq(friends.status, "accepted")
        )
      )
      .limit(1);

    if (friendship.length === 0) {
      return res.status(403).json({
        success: false,
        message:
          "You can only send thappads to your friends. Please send a friend request first.",
      });
    }

    // Create thappad record
    const newThappad = await db
      .insert(thappads)
      .values({
        senderId,
        receiverId,
        title,
        message: message || "",
        type,
        status: "sent",
        createdAt: new Date().toISOString(),
      })
      .returning();

    // Create notification record
    await db.insert(notifications).values({
      userId: receiverId,
      title: `${sender[0].name} sent you: ${title}`,
      body: message || `${title} from ${sender[0].name}`,
      data: JSON.stringify({
        thappadId: newThappad[0].id,
        senderId,
        senderName: sender[0].name,
        type: "thappad",
        title,
        message,
        imageUrl: imageUrl || null,
      }),
      type: "thappad",
      isRead: 0,
      createdAt: new Date().toISOString(),
    });

    const notify = await sendNotificationToExternalId(
    `user_${receiverId}`,
      title,
      message
    );

    res.status(200).json({
      success: true,
      message: "Thappad sent successfully",
      data: {
        thappad: newThappad[0],
        notificationSent: notify,
        receiverName: receiver[0].name,
      },
    });
  } catch (err) {
    console.error("Send thappad error:", err);
    res.status(500).json({
      success: false,
      message: "Error sending thappad",
      error: err,
    });
  }
});

// Get user's thappads (sent and received)
router.get("/thappads/:userId", async (req: Request, res: Response) => {
  const { userId } = req.params;
  const { type = "all", limit = "20", offset = "0" } = req.query;

  try {
    const db = getDbConnection();
    const userIdInt = parseInt(userId);

    let thappadResults;

    if (type === "received") {
      thappadResults = await db
        .select({
          id: thappads.id,
          title: thappads.title,
          message: thappads.message,
          type: thappads.type,
          status: thappads.status,
          createdAt: thappads.createdAt,
          senderId: thappads.senderId,
          receiverId: thappads.receiverId,
        })
        .from(thappads)
        .where(eq(thappads.receiverId, userIdInt))
        .orderBy(desc(thappads.createdAt))
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));
    } else if (type === "sent") {
      thappadResults = await db
        .select({
          id: thappads.id,
          title: thappads.title,
          message: thappads.message,
          type: thappads.type,
          status: thappads.status,
          createdAt: thappads.createdAt,
          senderId: thappads.senderId,
          receiverId: thappads.receiverId,
        })
        .from(thappads)
        .where(eq(thappads.senderId, userIdInt))
        .orderBy(desc(thappads.createdAt))
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));
    } else {
      thappadResults = await db
        .select({
          id: thappads.id,
          title: thappads.title,
          message: thappads.message,
          type: thappads.type,
          status: thappads.status,
          createdAt: thappads.createdAt,
          senderId: thappads.senderId,
          receiverId: thappads.receiverId,
        })
        .from(thappads)
        .where(
          or(
            eq(thappads.senderId, userIdInt),
            eq(thappads.receiverId, userIdInt)
          )
        )
        .orderBy(desc(thappads.createdAt))
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));
    }

    // Get sender info for each thappad
    const enrichedResults = await Promise.all(
      thappadResults.map(async (thappad) => {
        const senderInfo = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
          })
          .from(users)
          .where(eq(users.id, thappad.senderId))
          .limit(1);

        return {
          ...thappad,
          sender: senderInfo[0] || null,
        };
      })
    );

    res.status(200).json({
      success: true,
      data: enrichedResults,
    });
  } catch (err) {
    console.error("Get thappads error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching thappads",
      error: err,
    });
  }
});

// Get user's notifications
router.get("/notifications/:userId", async (req: Request, res: Response) => {
  const { userId } = req.params;
  const { unreadOnly = "false", limit = "20", offset = "0" } = req.query;

  try {
    const db = getDbConnection();
    const userIdInt = parseInt(userId);

    let result;

    if (unreadOnly === "true") {
      result = await db
        .select()
        .from(notifications)
        .where(
          and(eq(notifications.userId, userIdInt), eq(notifications.isRead, 0))
        )
        .orderBy(desc(notifications.createdAt))
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));
    } else {
      result = await db
        .select()
        .from(notifications)
        .where(eq(notifications.userId, userIdInt))
        .orderBy(desc(notifications.createdAt))
        .limit(parseInt(limit as string))
        .offset(parseInt(offset as string));
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error("Get notifications error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching notifications",
      error: err,
    });
  }
});

// Mark notification as read
router.put(
  "/notifications/:notificationId/read",
  async (req: Request, res: Response) => {
    const { notificationId } = req.params;

    try {
      const db = getDbConnection();

      await db
        .update(notifications)
        .set({ isRead: 1 })
        .where(eq(notifications.id, parseInt(notificationId)));

      res.status(200).json({
        success: true,
        message: "Notification marked as read",
      });
    } catch (err) {
      console.error("Mark notification read error:", err);
      res.status(500).json({
        success: false,
        message: "Error marking notification as read",
        error: err,
      });
    }
  }
);

// Send custom notification (admin/testing)
router.post("/send-notification", async (req: Request, res: Response) => {
  const { externalIds, title, body, data } = req.body;

  //append user_ prefix to externalIds
  const prefixedExternalIds = externalIds.map((id: string) => `user_${id}`);

  console.log(prefixedExternalIds, title, body, data);

  if (!prefixedExternalIds || !title || !body) {
    return res.status(400).json({
      success: false,
      message: "Missing required fields: externalIds, title, body",
    });
  }

  try {
    const success = await sendNotificationToMultipleExternalIds(
      prefixedExternalIds,
      title,
      body,
      data || {}
    );

    if (success) {
      res
        .status(200)
        .json({ success: true, message: "Notification sent successfully" });
    } else {
      res.status(500).json({
        success: false,
        message:
          "Failed to send notification - check if user is logged into OneSignal",
      });
    }
  } catch (error) {
    console.error("Send notification error:", error);
    res
      .status(500)
      .json({ success: false, message: "Error sending notification", error });
  }
});

// Get all users (for finding friends)
router.get("/users", async (req: Request, res: Response) => {
  const { search, excludeId } = req.query;

  try {
    const db = getDbConnection();

    let result;

    if (excludeId) {
      const excludeIdInt = parseInt(excludeId as string);
      result = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          createdAt: users.createdAt,
        })
        .from(users)
        .where(ne(users.id, excludeIdInt))
        .limit(50);
    } else {
      result = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          createdAt: users.createdAt,
        })
        .from(users)
        .limit(50);
    }

    // Simple search filter
    if (search) {
      const searchTerm = (search as string).toLowerCase();
      result = result.filter(
        (user) =>
          user.name.toLowerCase().includes(searchTerm) ||
          user.email.toLowerCase().includes(searchTerm)
      );
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error("Get users error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching users",
      error: err,
    });
  }
});

// Friend Management Endpoints

// Send friend request
router.post("/friends/request", async (req: Request, res: Response) => {
  const { userId, friendId } = req.body;

  if (!userId || !friendId) {
    return res.status(400).json({
      success: false,
      message: "Missing userId or friendId",
    });
  }

  if (userId === friendId) {
    return res.status(400).json({
      success: false,
      message: "Cannot send friend request to yourself",
    });
  }

  try {
    const db = getDbConnection();

    // Check if friend request already exists
    const existingRequest = await db
      .select()
      .from(friends)
      .where(
        or(
          and(eq(friends.userId, userId), eq(friends.friendId, friendId)),
          and(eq(friends.userId, friendId), eq(friends.friendId, userId))
        )
      )
      .limit(1);

    if (existingRequest.length > 0) {
      return res.status(409).json({
        success: false,
        message: "Friend request already exists or users are already friends",
      });
    }

    // Verify both users exist
    const [user, friend] = await Promise.all([
      db.select().from(users).where(eq(users.id, userId)).limit(1),
      db.select().from(users).where(eq(users.id, friendId)).limit(1),
    ]);

    if (user.length === 0 || friend.length === 0) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Create friend request
    await db.insert(friends).values({
      userId,
      friendId,
      status: "pending",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    // Create notification for the friend
    await db.insert(notifications).values({
      userId: friendId,
      title: "Friend Request",
      body: `${user[0].name} sent you a friend request`,
      data: JSON.stringify({
        type: "friend_request",
        userId,
        userName: user[0].name,
      }),
      type: "system",
      isRead: 0,
      createdAt: new Date().toISOString(),
    });

    await sendNotificationToExternalId(`user_${friend[0].id}`, "Friend Request", `${user[0].name} sent you a friend request`);

    res.status(200).json({
      success: true,
      message: "Friend request sent successfully",
    });
  } catch (err) {
    console.error("Send friend request error:", err);
    res.status(500).json({
      success: false,
      message: "Error sending friend request",
      error: err,
    });
  }
});

// Accept friend request
router.post("/friends/accept", async (req: Request, res: Response) => {
  const { requestId } = req.body;

  if (!requestId) {
    return res.status(400).json({
      success: false,
      message: "Missing requestId",
    });
  }

  try {
    const db = getDbConnection();

    // Get the friend request
    const request = await db
      .select()
      .from(friends)
      .where(eq(friends.id, requestId))
      .limit(1);

    if (request.length === 0) {
      return res.status(404).json({
        success: false,
        message: "Friend request not found",
      });
    }

    if (request[0].status !== "pending") {
      return res.status(400).json({
        success: false,
        message: "Friend request is not pending",
      });
    }

    // Update the request status
    await db
      .update(friends)
      .set({
        status: "accepted",
        updatedAt: new Date().toISOString(),
      })
      .where(eq(friends.id, requestId));

    await sendNotificationToExternalId(`user_${request[0].userId}`, "Friend Request Accepted", `Your friend request has been accepted`);

    res.status(200).json({
      success: true,
      message: "Friend request accepted",
    });
  } catch (err) {
    console.error("Accept friend request error:", err);
    res.status(500).json({
      success: false,
      message: "Error accepting friend request",
      error: err,
    });
  }
});

// Get user's friends
router.get("/friends/:userId", async (req: Request, res: Response) => {
  const { userId } = req.params;

  try {
    const db = getDbConnection();
    const userIdInt = parseInt(userId);

    // Get all accepted friendships where user is either the requester or recipient
    const friendships = await db
      .select({
        id: friends.id,
        userId: friends.userId,
        friendId: friends.friendId,
        status: friends.status,
        createdAt: friends.createdAt,
      })
      .from(friends)
      .where(
        and(
          or(eq(friends.userId, userIdInt), eq(friends.friendId, userIdInt)),
          eq(friends.status, "accepted")
        )
      );

    // Get friend details
    const friendDetails = await Promise.all(
      friendships.map(async (friendship) => {
        const friendUserId =
          friendship.userId === userIdInt
            ? friendship.friendId
            : friendship.userId;
        const friendUser = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(eq(users.id, friendUserId))
          .limit(1);

        return friendUser[0];
      })
    );

    res.status(200).json({
      success: true,
      data: friendDetails,
    });
  } catch (err) {
    console.error("Get friends error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching friends",
      error: err,
    });
  }
});

// Get pending friend requests
router.get("/friends/requests/:userId", async (req: Request, res: Response) => {
  const { userId } = req.params;

  try {
    const db = getDbConnection();
    const userIdInt = parseInt(userId);

    // Get pending requests where user is the recipient
    const requests = await db
      .select({
        id: friends.id,
        userId: friends.userId,
        friendId: friends.friendId,
        status: friends.status,
        createdAt: friends.createdAt,
      })
      .from(friends)
      .where(
        and(eq(friends.friendId, userIdInt), eq(friends.status, "pending"))
      );

    // Get requester details
    const requestDetails = await Promise.all(
      requests.map(async (request) => {
        const requesterUser = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(eq(users.id, request.userId))
          .limit(1);

        return {
          requestId: request.id,
          requester: requesterUser[0],
          createdAt: request.createdAt,
        };
      })
    );

    res.status(200).json({
      success: true,
      data: requestDetails,
    });
  } catch (err) {
    console.error("Get friend requests error:", err);
    res.status(500).json({
      success: false,
      message: "Error fetching friend requests",
      error: err,
    });
  }
});

// Remove friend
router.delete(
  "/friends/:userId/:friendId",
  async (req: Request, res: Response) => {
    const { userId, friendId } = req.params;

    try {
      const db = getDbConnection();
      const userIdInt = parseInt(userId);
      const friendIdInt = parseInt(friendId);

      // Remove friendship (both directions)
      await db
        .delete(friends)
        .where(
          or(
            and(
              eq(friends.userId, userIdInt),
              eq(friends.friendId, friendIdInt)
            ),
            and(
              eq(friends.userId, friendIdInt),
              eq(friends.friendId, userIdInt)
            )
          )
        );

      res.status(200).json({
        success: true,
        message: "Friend removed successfully",
      });
    } catch (err) {
      console.error("Remove friend error:", err);
      res.status(500).json({
        success: false,
        message: "Error removing friend",
        error: err,
      });
    }
  }
);

// Check if users are friends
router.get(
  "/friends/check/:userId/:friendId",
  async (req: Request, res: Response) => {
    const { userId, friendId } = req.params;

    try {
      const db = getDbConnection();
      const userIdInt = parseInt(userId);
      const friendIdInt = parseInt(friendId);

      const friendship = await db
        .select()
        .from(friends)
        .where(
          and(
            or(
              and(
                eq(friends.userId, userIdInt),
                eq(friends.friendId, friendIdInt)
              ),
              and(
                eq(friends.userId, friendIdInt),
                eq(friends.friendId, userIdInt)
              )
            ),
            eq(friends.status, "accepted")
          )
        )
        .limit(1);

      res.status(200).json({
        success: true,
        areFriends: friendship.length > 0,
      });
    } catch (err) {
      console.error("Check friendship error:", err);
      res.status(500).json({
        success: false,
        message: "Error checking friendship",
        error: err,
      });
    }
  }
);

export default router;
