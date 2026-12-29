import { defineApp } from "convex/server";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import workpool from "@convex-dev/workpool/convex.config.js";

const app = defineApp();
app.use(rateLimiter);
// Matches each new or edited notice against the things people are watching.
app.use(workpool, { name: "matchPool" });

export default app;
