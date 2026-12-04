import { getStore } from '@netlify/blobs';
import { createApp } from '../../server/app.mjs';
export default createApp({getStore:()=>getStore({name:process.env.CONTENT_STORE||'ume-umami-production',consistency:'strong'})});
export const config={path:['/api/content','/api/admin/content','/api/session','/api/logout','/api/upload','/api/media/*','/api/video-upload','/api/video-upload/*','/api/video/*']};
