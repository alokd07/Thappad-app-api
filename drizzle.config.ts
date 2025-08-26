export default {
  schema: './src/schema.ts',
  out: './drizzle',
  breakpoints: true,
  dbCredentials: {
    url: process.env.TURSO_DATABASE_URL!,
    authToken: process.env.TURSO_AUTH_TOKEN!,
  },
};
