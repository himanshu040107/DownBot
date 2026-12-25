const apiOrigin = (import.meta.env.VITE_API_ORIGIN || '').replace(/\/+$/, '');

export const API_BASE_URL = `${apiOrigin}/api/v1`;
