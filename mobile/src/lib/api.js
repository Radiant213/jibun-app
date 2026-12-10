import * as SecureStore from "expo-secure-store";

const rawApiUrl = (process.env.EXPO_PUBLIC_API_URL || "https://jibun.radiantcode.web.id").trim();
export const API_URL = rawApiUrl.replace(/\/+$/, "").replace(/\/api$/, "");

export function resolveAvatarUrl(avatarUrl) {
  if (!avatarUrl || typeof avatarUrl !== "string") return "";
  const clean = avatarUrl.trim();
  if (!clean) return "";
  if (/^https?:\/\//i.test(clean) || clean.startsWith("data:") || clean.startsWith("blob:")) {
    return clean;
  }
  if (clean.startsWith("/")) {
    return `${API_URL}${clean}`;
  }
  return clean;
}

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
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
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

// --- Auth & Profile ---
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

export function forgotPassword(email) {
  return request("/api/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

export function resetPassword({ email, otp_code, new_password }) {
  return request("/api/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ email, otp_code, new_password }),
  });
}

export function fetchMe() {
  return request("/api/auth/me");
}

export function updateProfile(payload) {
  return request("/api/auth/profile", {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export async function uploadAvatar(asset) {
  const token = await getToken();
  const uri = asset?.uri;
  if (!uri) {
    throw new Error("File foto tidak ditemukan.");
  }

  const rawName = asset.fileName || uri.split("/").pop() || `avatar_${Date.now()}.jpg`;
  const lower = rawName.toLowerCase();
  const mimeType =
    asset.mimeType ||
    (lower.endsWith(".png")
      ? "image/png"
      : lower.endsWith(".webp")
        ? "image/webp"
        : "image/jpeg");

  const form = new FormData();
  form.append("avatar", {
    uri,
    name: rawName,
    type: mimeType,
  });

  const res = await fetch(`${API_URL}/api/auth/avatar`, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      Accept: "application/json",
    },
    body: form,
  });

  if (res.status === 401) {
    await clearToken();
    onUnauthorizedCallback?.();
    throw new Error("Sesi berakhir, silakan masuk kembali.");
  }

  if (!res.ok) {
    let message = `Upload gagal (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Abaikan jika error bukan JSON
    }
    throw new Error(message);
  }

  return res.json();
}

export function changePassword({ current_password, new_password }) {
  return request("/api/auth/change-password", {
    method: "POST",
    body: JSON.stringify({
      ...(current_password ? { current_password } : {}),
      new_password,
    }),
  });
}

export function savePushToken(token) {
  return request("/api/auth/push-token", {
    method: "POST",
    body: JSON.stringify({ token }),
  });
}

// --- Calendar & Schedules ---
export function fetchCalendarEvents(start, end) {
  const params = [];
  if (start) params.push(`start=${encodeURIComponent(start)}`);
  if (end) params.push(`end=${encodeURIComponent(end)}`);
  const qs = params.length > 0 ? `?${params.join("&")}` : "";
  return request(`/api/calendar/events${qs}`);
}

export function fetchSchedules(start, end) {
  const params = [];
  if (start) params.push(`start=${encodeURIComponent(start)}`);
  if (end) params.push(`end=${encodeURIComponent(end)}`);
  const qs = params.length > 0 ? `?${params.join("&")}` : "";
  return request(`/api/schedules${qs}`);
}

export function createSchedule(payload) {
  return request("/api/schedules", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateSchedule(id, payload) {
  return request(`/api/schedules/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteSchedule(id) {
  return request(`/api/schedules/${id}`, { method: "DELETE" });
}

// --- Protocols, Home Reset, Habits ---
export function fetchProtocols() {
  return request("/api/protocols");
}

export function createProtocol({ mode, title, is_mandatory = true, sort_order = 0 }) {
  return request("/api/protocols", {
    method: "POST",
    body: JSON.stringify({ mode, title, is_mandatory, sort_order }),
  });
}

export function deleteProtocol(id) {
  return request(`/api/protocols/${id}`, { method: "DELETE" });
}

export function toggleProtocol(id) {
  return request(`/api/protocols/${id}/toggle`, { method: "POST" });
}

export function fetchHomeResets() {
  return request("/api/home-resets");
}

export function createHomeReset({ title, schedule_label = "Harian" }) {
  return request("/api/home-resets", {
    method: "POST",
    body: JSON.stringify({ title, schedule_label }),
  });
}

export function deleteHomeReset(id) {
  return request(`/api/home-resets/${id}`, { method: "DELETE" });
}

export function toggleHomeReset(id) {
  return request(`/api/home-resets/${id}/toggle`, { method: "POST" });
}

export function fetchHabits() {
  return request("/api/habits");
}

export function createHabit({ title, category = "Kesehatan", target_frequency = 1 }) {
  return request("/api/habits", {
    method: "POST",
    body: JSON.stringify({
      title,
      category,
      target_frequency: Number(target_frequency) || 1,
    }),
  });
}

export function deleteHabit(id) {
  return request(`/api/habits/${id}`, { method: "DELETE" });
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

export function deleteFocusShield(id) {
  return request(`/api/focus-shield/${id}`, { method: "DELETE" });
}

export function logFocusUrge({ trigger_tag, action_taken, survived = true }) {
  return request("/api/focus-shield/urge", {
    method: "POST",
    body: JSON.stringify({ trigger_tag, action_taken, survived }),
  });
}

// --- Health & Workouts ---
export function fetchHealthSummary() {
  return request("/api/health/summary");
}

export function upsertHealthCheckin(payload) {
  return request("/api/health/checkin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchWorkouts() {
  return request("/api/workouts");
}

export function createWorkout(payload) {
  return request("/api/workouts", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteWorkout(id) {
  return request(`/api/workouts/${id}`, { method: "DELETE" });
}

export function syncWorkouts(workouts) {
  return request("/api/workouts/sync", {
    method: "POST",
    body: JSON.stringify({ workouts }),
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

// --- Goals ---
export function fetchGoals() {
  return request("/api/goals");
}

export function createGoal(payload) {
  return request("/api/goals", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateGoal(id, payload) {
  return request(`/api/goals/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteGoal(id) {
  return request(`/api/goals/${id}`, { method: "DELETE" });
}

// --- Notes ---
export function fetchNotes() {
  return request("/api/notes");
}

export function createNote(payload) {
  return request("/api/notes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateNote(id, payload) {
  return request(`/api/notes/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteNote(id) {
  return request(`/api/notes/${id}`, { method: "DELETE" });
}

// --- Transactions ---
export function fetchTransactions(month) {
  const qs = month ? `?month=${encodeURIComponent(month)}` : "";
  return request(`/api/transactions${qs}`);
}

export function createTransaction(payload) {
  return request("/api/transactions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function updateTransaction(id, payload) {
  return request(`/api/transactions/${id}`, {
    method: "PATCH",
    body: JSON.stringify(payload),
  });
}

export function deleteTransaction(id) {
  return request(`/api/transactions/${id}`, { method: "DELETE" });
}

// --- Focus Sessions ---
export function fetchFocusSessions() {
  return request("/api/focus-sessions");
}

export function createFocusSession(payload) {
  return request("/api/focus-sessions", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteFocusSession(id) {
  return request(`/api/focus-sessions/${id}`, { method: "DELETE" });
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
