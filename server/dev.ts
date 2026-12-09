import 'dotenv/config';
import { serve } from '@hono/node-server';
import { createApp } from './createApp';

const app = createApp();

serve({ fetch: app.fetch, port: 8080 }, () => {
  console.log('API server running on http://localhost:8080');
});
