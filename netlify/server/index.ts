import type { Config } from '@netlify/server';
import { createApp } from '../../server.ts';

process.env.NETLIFY_SERVER_RUNNER = 'true';

const app = await createApp();
const port = Number(process.env.PORT) || 3000;

app.listen(port, () => {
  console.log(`Netlify Server listening on port ${port}`);
});

export const config: Config = {
  path: '/*',
  size: 'small',
};
