// First import, so .env is loaded before the other modules (e.g. redis) read it
import "dotenv/config";

import express from "express";
import proxy from "express-http-proxy";
import cors from "cors";
import cookieParser from "cookie-parser";
import protect from "./middleware/auth.middleware.js";
import { getCurrentUser } from "./controllers/user.controller.js";
import { ProxyHeader } from "./utils/ProxyHeders.js";

const PORT = process.env.PORT;

const app = express();

app.use(
  cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
  })
);

app.use(cookieParser());

app.use("/auth", proxy(process.env.AUTH_SERVICE));
app.get('/me',protect,getCurrentUser)
app.use('/chat',protect,ProxyHeader(process.env.CHAT_SERVICE))
app.use("/agent",protect,ProxyHeader(process.env.AGENT_SERVICE)); // adds x-user-id for the agent service
app.use('/payment',protect,ProxyHeader(process.env.PAYMENT_SERVICE))

app.get("/", (req, res) => {
  res.json({ message: "Gateway of Sloth Ai" });
});

app.listen(PORT, () => {
  console.log(`Gateway started at ${PORT}`);
  console.log("Allowed frontend:", JSON.stringify(process.env.FRONTEND_URL));
});
