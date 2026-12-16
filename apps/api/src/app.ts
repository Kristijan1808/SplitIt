import { sessionRefresh } from "./services/session-refresh.js";
import "dotenv/config";
import express from "express";
import cors from "cors";
import { groupRouter } from "./routes/group.routes.js";
import { healthRouter } from "./routes/health.routes.js";
import { billRouter } from "./routes/bill.routes.js";
import { authRouter } from "./routes/auth.routes.js";
import { administrationRouter } from "./routes/administration.routes.js";
import { subscriptionRouter } from "./routes/subscription.routes.js";
import { errorHandler } from "./middleware.error.js";

import { billPermissions, guestSession } from "./services/bill-permissions.js";
const app = express();
// Iza tunela/proxyja (devtunnels, Render, Nginx, Vite /api proxy…) zahtjevi dolaze s adrese proxyja.
// TRUST_PROXY u .env: broj proxyja ispred servera (zadano 1) ili "false" ako je server izravno na internetu.
// Uz taj broj uvijek se vjeruje i lokalnim proxyjima na istom računalu (127.0.0.1), npr. Vite /api
// proxyju iza tunela, kako bi ograničenje pokušaja radilo po stvarnom korisniku.
const trustProxy = (process.env.TRUST_PROXY ?? "1").trim().toLowerCase();
const isLoopback = (addr: string) => addr === "::1" || addr.startsWith("127.") || addr.startsWith("::ffff:127.");
app.set(
  "trust proxy",
  trustProxy === "false" || trustProxy === "0"
    ? false
    : /^\d+$/.test(trustProxy)
      ? (addr: string, hop: number) => hop < Number(trustProxy) || isLoopback(addr)
      : trustProxy,
);

const WEB_ORIGIN = process.env.WEB_ORIGIN ?? "http://localhost:5173";

const allowedOrigins = [
  "http://localhost:8081",
  "https://split-it-web-three.vercel.app",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  // Kosa crta na kraju ("https://…/") nikad ne odgovara pregledniku, koji šalje origin bez nje.
  ...WEB_ORIGIN.split(",").map((origin) => origin.trim().replace(/\/+$/, "")),
].filter(Boolean);

// Tijekom razvoja dopusti i VS Code tunel za web (port 5173), da se aplikacija može testirati na mobitelu.
const devTunnel = /^https:\/\/[a-z0-9-]+-5173\.[a-z0-9]+\.devtunnels\.ms$/;
const isAllowedOrigin = (origin: string | undefined) =>
  !origin || allowedOrigins.includes(origin) || (process.env.NODE_ENV !== "production" && devTunnel.test(origin));

app.use(
  cors({
    origin: (origin, done) => done(null, isAllowedOrigin(origin)),
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-SplitIt-Participant-Id",
      "X-SplitIt-Guest-Token",
      "X-SplitIt-Language",
    ],
    // Obnovljeni token i obavijest o isteku prijave (vidi services/session-refresh.ts).
    exposedHeaders: ["X-SplitIt-Token", "X-SplitIt-Auth"],
  }),
);
app.use(sessionRefresh);

// Base64 adds approximately one third to the binary image size. Only this route
// accepts a larger JSON body; all other routes retain the default limit.
app.use("/ai/parse-bill", express.json({ limit: "14mb" }));
app.use(express.json());
app.post("/guest-session", guestSession);
app.use(billPermissions);

app.use("/ai", billRouter);
app.use("/", healthRouter);
app.use("/auth", authRouter);
app.use("/administration", administrationRouter);
app.use("/subscriptions", subscriptionRouter);
app.use("/groups", groupRouter);

app.use(errorHandler);

export default app;
