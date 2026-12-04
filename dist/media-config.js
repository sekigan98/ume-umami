// Límites compartidos entre el panel y la API. Mantener el video por debajo
// del máximo de respuesta streaming de Netlify, incluso sin cabecera Range.
export const MAX_VIDEO_BYTES=16*1024*1024;
export const MAX_VIDEO_SECONDS=120;
export const VIDEO_CHUNK_BYTES=1024*1024;
export const VIDEO_MIMES=['video/mp4','video/webm','video/quicktime'];
export const VIDEO_ACCEPT='image/jpeg,image/png,image/webp,video/mp4,video/webm,video/quicktime,.mp4,.m4v,.webm,.mov';
