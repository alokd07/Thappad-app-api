require("dotenv").config();

const OneSignal = require("onesignal-node");

const client = new OneSignal.Client(
  process.env.ONESIGNAL_APP_ID,
  process.env.ONESIGNAL_REST_API_KEY
);

export async function sendNotificationToExternalId(
  externalId,
  heading,
  message,
  data = {}
) {
  const notification = {
    contents: { en: message },
    headings: { en: heading },
    include_external_user_ids: [externalId],
    data: data,
  };

  try {
    const response = await client.createNotification(notification);
    return response;
  } catch (error) {
    console.error("Error sending notification:", error);
    throw error;
  }
}
