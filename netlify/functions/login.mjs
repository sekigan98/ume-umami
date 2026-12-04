import { createApp } from '../../server/app.mjs';
export default createApp();
export const config={path:'/api/login',rateLimit:{windowLimit:8,windowSize:60,aggregateBy:['ip','domain']}};
