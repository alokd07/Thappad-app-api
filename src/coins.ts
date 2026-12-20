// Boo Coin rules. The server is the only place balances change.
export const SIGNUP_BONUS = 100;
export const DAILY_REWARD = 10;
export const MESSAGE_COST = 2;
export const MESSAGE_TYPES = ["thappad", "love", "romance"];

// The day a daily reward belongs to, in India time (YYYY-MM-DD).
export const today = () =>
  new Date(Date.now() + 5.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
