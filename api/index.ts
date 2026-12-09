import { handle } from "@hono/node-server/vercel";
import { createApp } from "../server/createApp";

export default handle(createApp());
