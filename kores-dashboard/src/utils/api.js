const configuredApiHost = import.meta.env.VITE_API_URL;
const API_BASE = configuredApiHost
  ? `${/^https?:\/\//i.test(configuredApiHost) ? configuredApiHost : `https://${configuredApiHost}`}`.replace(/\/+$/, '').replace(/\/api$/i, '') + '/api'
  : '/api';
const TOKEN_KEY = 'kores_access_token';
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (token) => token ? localStorage.setItem(TOKEN_KEY, token) : localStorage.removeItem(TOKEN_KEY);
export async function apiRequest(path, options = {}) {
  const token = getToken();
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData;
  const headers = { ...(options.body && !isFormData ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...options.headers };
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401 && token) setToken(null);
    throw new Error(payload.message || `Request failed (${response.status})`);
  }
  return payload;
}
export async function loginRequest(email, password) {
  const result = await apiRequest('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
  setToken(result.token);
  return result.user;
}
export function logout() { setToken(null); }
