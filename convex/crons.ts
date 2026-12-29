import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// The agency publishes on US working days. 15:30 UTC is mid-morning there.
crons.daily(
  "check the product recall feed",
  { hourUTC: 15, minuteUTC: 30 },
  internal.feeds.daily,
);

export default crons;
