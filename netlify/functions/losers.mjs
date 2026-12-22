import { getStore } from '@netlify/blobs';
import { handle } from '../losers-core.mjs';

export default (req) => handle(req, getStore({ name: 'losers', consistency: 'strong' }));
export const config = { path: '/api/losers', rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
