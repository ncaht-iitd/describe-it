// Accounts and tactile requests, through our own server (server/routes/authRoutes.js and
// tactileRoutes.js). The browser keeps the session token in localStorage and sends it as
// "Authorization: Bearer ...". Cookies are not used because the site and the API are on
// different onrender.com addresses, where browsers block third-party cookies.
import axios from 'axios';

const API = import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000';
const TOKEN_KEY = 'describeit.session';
const PENDING_KEY = 'pendingTactileRequest';

const getToken = () => localStorage.getItem(TOKEN_KEY);
const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);
const clearToken = () => localStorage.removeItem(TOKEN_KEY);

/** Headers for a signed-in request ({} when nobody is signed in). */
export const authHeaders = () => {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
};

// Pass on the server's own message (it is written for people) instead of "Request failed with status 400"
const readable = (err, fallback) => new Error(err.response?.data?.error || fallback);

async function call(method, path, { data, fallback, ...config } = {}) {
  try {
    const res = await axios({ method, url: `${API}${path}`, data, ...config, headers: { ...authHeaders(), ...config.headers } });
    return res.data;
  } catch (err) {
    if (err.response?.status === 401) clearToken();
    throw readable(err, fallback || 'Something went wrong. Try again.');
  }
}

// ---------- accounts ----------

export const signup = async (email, password, name) => {
  const res = await call('post', '/api/auth/signup', {
    data: { email, password, name }, fallback: 'Your account could not be created. Try again.',
  });
  setToken(res.token);
  return res.user;
};

export const login = async (email, password) => {
  const res = await call('post', '/api/auth/login', {
    data: { email, password }, fallback: 'You could not be logged in. Try again.',
  });
  setToken(res.token);
  return res.user;
};

export const logout = async () => {
  try {
    if (getToken()) await call('post', '/api/auth/logout');
  } finally {
    clearToken();
  }
  return true;
};

/** The signed-in user ({ id, name, email, isAdmin }) or null. */
export const getCurrentUser = async () => {
  if (!getToken()) return null;
  const res = await call('get', '/api/me', { fallback: 'Your account could not be checked.' });
  if (!res.user) clearToken();
  return res.user || null;
};

export const isLoggedIn = async () => {
  try {
    return Boolean(await getCurrentUser());
  } catch {
    return false;
  }
};

export const isAdmin = async () => {
  try {
    return Boolean((await getCurrentUser())?.isAdmin);
  } catch {
    return false;
  }
};

// ---------- tactile requests ----------

// Images need the session token, which an <img src> cannot send, so fetch them and use a blob URL
async function withImage(request) {
  if (!request.hasImage) return { ...request, imagePreview: null };
  try {
    const blob = await call('get', `/api/tactile-requests/${request.id}/image`, { responseType: 'blob' });
    return { ...request, imagePreview: URL.createObjectURL(blob) };
  } catch {
    return { ...request, imagePreview: null };
  }
}

export const submitTactileRequest = async (imageFile, description, additionalInfo = '') => {
  if (!getToken()) throw new Error('Log in to send a tactile request.');
  const form = new FormData();
  form.append('image', imageFile);
  form.append('description', description);
  form.append('additionalInfo', additionalInfo || '');
  const res = await call('post', '/api/tactile-requests', {
    data: form, fallback: 'Your request could not be sent. Try again.',
  });
  clearPendingTactileRequest();
  return res.data;
};

export const getUserTactileRequests = async () => {
  const res = await call('get', '/api/tactile-requests', { fallback: 'Your requests could not be loaded.' });
  return Promise.all(res.data.map(withImage));
};

/** Admins only: every user's requests, with the user's name and email. */
export const getAllTactileRequests = async () => {
  const res = await call('get', '/api/tactile-requests?all=true', { fallback: 'The requests could not be loaded.' });
  return Promise.all(res.data.map(withImage));
};

export const updateTactileRequestStatus = async (requestId, status, estimatedCompletionDate) => {
  const data = { status };
  if (estimatedCompletionDate !== undefined) data.estimatedCompletionDate = estimatedCompletionDate;
  const res = await call('patch', `/api/tactile-requests/${requestId}`, {
    data, fallback: 'The request could not be updated.',
  });
  return res.data;
};

export const deleteTactileRequest = async (requestId) => {
  await call('delete', `/api/tactile-requests/${requestId}`, { fallback: 'The request could not be deleted.' });
  return true;
};

// A request started before logging in waits here (image as a data URL) until the user logs in
export const getPendingTactileRequest = () => {
  try {
    return JSON.parse(localStorage.getItem(PENDING_KEY) || 'null');
  } catch {
    return null;
  }
};

export const clearPendingTactileRequest = () => localStorage.removeItem(PENDING_KEY);
