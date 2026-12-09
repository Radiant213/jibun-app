import * as SecureStore from "expo-secure-store";

const rawApiUrl = (process.env.EXPO_PUBLIC_API_URL || "https://jibun.radiantcode.web.id").trim();
export const API_URL = rawApiUrl.replace(/\/+$/, "").replace(/\/api$/, "");

const TOKEN_KEY = "jibun_jwt_token";

let onUnauthorizedCallback = null;

export function setOnUnauthorized(cb) {
  onUnauthorizedCallback = cb;
}

export async function getToken() {
  try {
    return (await SecureStore.getItemAsync(TOKEN_KEY)) || "";
  } catch {
    return "";
  }
}

export async function saveToken(token) {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
}

export async function clearToken() {
  try {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Abaikan error jika token sudah tidak ada
  }
}

const PUBLIC_AUTH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
]);

async function request(path, options = {}) {
  const token = await getToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers,
  });

  if (res.status === 401 && !PUBLIC_AUTH_PATHS.has(path)) {
    await clearToken();
    onUnauthorizedCallback?.();
    throw new Error("Sesi berakhir, silakan masuk kembali.");
  }

  if (!res.ok) {
    let message = `Request gagal (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Abaikan jika body error bukan JSON
    }
    throw new Error(message);
  }

  if (res.status === 204) return null;
  return res.json();
}

// --- Auth ---
export function loginUser({ email, password }) {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function registerUser({ name, email, password }) {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
}

export function fetchMe() {
  return request("/api/auth/me");
}

export function savePushToken(token) {
  return request("/api/auth/push-token", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

// --- Health & Workout Sync ---
export function fetchHealthSummary() {
  return request("/api/health/summary");
}

export function upsertHealthCheckin(payload) {
  return request("/api/health/checkin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function syncWorkouts(workouts) {
  return request("/api/workouts/sync", {
    method: "POST",
    body: JSON.stringify({ workouts }),
  });
}

// --- Hari Ini (Protocols, Home Reset, Habits) ---
export function fetchProtocols() {
  return request("/api/protocols");
}

export function toggleProtocol(id) {
  return request(`/api/protocols/${id}/toggle`, { method: "POST" });
}

export function fetchHomeResets() {
  return request("/api/home-resets");
}

export function toggleHomeReset(id) {
  return request(`/api/home-resets/${id}/toggle`, { method: "POST" });
}

export function fetchHabits() {
  return request("/api/habits");
}

export function toggleHabitCheckin(id, note = null) {
  return request(`/api/habits/${id}/checkin`, {
    method: "POST",
    body: JSON.stringify({ note }),
  });
}

// --- Focus Shield ---
export function fetchFocusShield() {
  return request("/api/focus-shield");
}

export function createFocusShield(label) {
  return request("/api/focus-shield", {
    method: "POST",
    body: JSON.stringify({ label }),
  });
}

export function resetFocusShield(id, label = null) {
  return request(`/api/focus-shield/${id}/reset`, {
    method: "POST",
    body: JSON.stringify({ label }),
  });
}

export function logFocusUrge({ trigger_tag, action_taken, survived = true }) {
  return request("/api/focus-shield/urge", {
    method: "POST",
    body: JSON.stringify({ trigger_tag, action_taken, survived }),
  });
}

// --- Tasks ---
export function fetchTasks() {
  return request("/api/tasks");
}

export function createTask(payload) {
  return request("/api/tasks", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateTask(id, payload) {
  return request(`/api/tasks/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteTask(id) {
  return request(`/api/tasks/${id}`, { method: "DELETE" });
}

// --- Social ---
export function fetchSocialOverview() {
  return request("/api/social/overview");
}

export function searchUsers(q) {
  return request(`/api/social/search?q=${encodeURIComponent(q)}`);
}

export function requestFriend(payload) {
  return request("/api/social/friends/request", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function acceptFriend(id) {
  return request(`/api/social/friends/${id}/accept`, { method: "POST" });
}

export function deleteFriend(id) {
  return request(`/api/social/friends/${id}`, { method: "DELETE" });
}

export function nudgeFriend(friendId, message = null) {
  return request(`/api/social/nudge/${friendId}`, {
    method: "POST",
    body: JSON.stringify(message ? { message } : {}),
  });
}
