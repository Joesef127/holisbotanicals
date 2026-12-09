import { serve } from "@hono/node-server";
import { createApp } from "./createApp";

const app = createApp();

const port = Number(process.env.PORT) || 8080;
serve({ fetch: app.fetch, port }, () => {
  console.log(`API server running on port ${port}`);
});
