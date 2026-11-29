import { createServer } from "http";
import express from "express";
import cors from "cors";
import mongoose from "mongoose";
import { config, getModelTag } from "./config";
import { connectDb } from "./db";
import billsRouter from "./routes/bills";
import authRouter, { usersRouter } from "./routes/auth";
import roomsRouter from "./routes/rooms";
import { startCleanupScheduler } from "./services/cleanup";
import { initSocket } from "./sockets";
import { corsOptions } from "./config/cors";
import multer from "multer";
import { apiLimiter } from "./middleware/rateLimit";
import { logNetworkInfo } from "./utils/networkUrl";

const app = express();

// Render (and Netlify in front of it) are reverse proxies; trust the first hop
// so req.ip is the caller rather than the load balancer.
app.set("trust proxy", 1);
app.use(cors(corsOptions));
app.use(express.json({ limit: "200kb" }));

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.use(apiLimiter);
app.use("/auth", authRouter);
app.use("/users", usersRouter);
app.use("/bills", billsRouter);
app.use("/rooms", roomsRouter);

app.use(
  (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE" ? "Image is too large (max 10 MB)" : "Invalid upload";
      res.status(400).json({ error: message });
      return;
    }
    if (err.message?.startsWith("Only image files")) {
      res.status(400).json({ error: err.message });
      return;
    }
    console.error(err);
    // Don't send internal error details to clients.
    res.status(500).json({ error: "Internal server error" });
  }
);

const httpServer = createServer(app);
let server = httpServer;

async function shutdown(signal: string) {
  console.log(`\n${signal} received, shutting down...`);

  await new Promise<void>((resolve) => {
    httpServer.close(() => resolve());
  });

  await mongoose.connection.close().catch(() => undefined);
  process.exit(0);
}

async function main() {
  await connectDb();
  startCleanupScheduler();
  initSocket(httpServer);

  httpServer.listen(config.port, "0.0.0.0", () => {
    console.log(`ZapTab API running on http://localhost:${config.port}`);
    logNetworkInfo();
    console.log(
      `Bill parser: ${config.parserMode}` +
        (config.parserMode === "vision" ? ` (${getModelTag()})` : "")
    );
  });

  httpServer.on("error", (err: NodeJS.ErrnoException) => {
    if (err.code === "EADDRINUSE") {
      console.error(
        `Port ${config.port} is already in use. Run: pnpm free-port`
      );
      process.exit(1);
    }
    throw err;
  });

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

main().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
