import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

// Loaded after dotenv so Firebase settings from .env are visible.
const router = require("./src/router").default;
const couple = require("./src/couple").default;

const app = express();
app.use(express.json({ limit: "20kb" }));
app.use(cors());
app.use((req, res, next) => {
  res.on("finish", () => console.log(`${req.method} ${req.originalUrl} ${res.statusCode}`));
  next();
});

app.get("/api", (_req, res) => {
  res.json({ message: "Welcome to the Boop API!", status: "running" });
});

app.use("/", router);
app.use("/", couple);

app.use("*", (_req, res) => {
  res.status(404).json({ message: "Route not found" });
});

export default app;

if (require.main === module) {
  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, "0.0.0.0", () => console.log(`Server is running at http://localhost:${PORT}`));
}
