const rawApiUrl = (import.meta.env.VITE_API_URL ?? "http://localhost:8080").trim();
export const API_URL = rawApiUrl.replace(/\/+$/, "").replace(/\/api$/, "");
const TOKEN_KEY = "jibun:token";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setAuthToken(token) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function clearAuthToken() {
  localStorage.removeItem(TOKEN_KEY);
}

const PUBLIC_AUTH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/google",
  "/api/auth/forgot-password",
  "/api/auth/reset-password",
]);

async function request(path, options = {}) {
  const token = getToken();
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
    clearAuthToken();
    const p = window.location.pathname;
    if (p !== "/login" && p !== "/register" && p !== "/forgot-password") {
      window.location.replace("/login");
    }
    throw new Error("Sesi berakhir, silakan login kembali.");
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
export function registerUser({ name, email, password }) {
  return request("/api/auth/register", {
    method: "POST",
    body: JSON.stringify({ name, email, password }),
  });
}

export function loginUser({ email, password }) {
  return request("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
}

export function googleLogin(code) {
  return request("/api/auth/google", {
    method: "POST",
    body: JSON.stringify({ code }),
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

export async function uploadAvatar(file) {
  const token = getToken();
  const form = new FormData();
  form.append("avatar", file);

  const res = await fetch(`${API_URL}/api/auth/avatar`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: form,
  });

  if (res.status === 401) {
    clearAuthToken();
    window.location.replace("/login");
    throw new Error("Sesi berakhir, silakan login kembali.");
  }

  if (!res.ok) {
    let message = `Upload gagal (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      /* ignore */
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

// --- Calendar ---
export function connectGoogleCalendar(code) {
  return request("/api/calendar/connect", {
    method: "POST",
    body: JSON.stringify({ code }),
  });
}

export function fetchCalendarEvents(start, end) {
  const params = new URLSearchParams();
  if (start) params.set("start", start);
  if (end) params.set("end", end);
  const qs = params.toString();
  return request(`/api/calendar/events${qs ? `?${qs}` : ""}`);
}

// --- Habits ---
export function fetchHabits() {
  return request("/api/habits");
}

export function createHabit({ title, category, target_frequency = 1 }) {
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

// --- Daily Protocol ---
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

// --- Home Reset ---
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

// --- Focus Shield (Multi-Tracker) ---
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
export function fetchHealthSummary(date = null) {
  const qs = date ? `?date=${encodeURIComponent(date)}` : "";
  return request(`/api/health/summary${qs}`);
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

// --- Schedules ---
export function fetchSchedules(start, end) {
  const params = new URLSearchParams();
  if (start) params.set("start", start);
  if (end) params.set("end", end);
  const qs = params.toString();
  return request(`/api/schedules${qs ? `?${qs}` : ""}`);
}

export function createSchedule(payload) {
  return request("/api/schedules", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteSchedule(id) {
  return request(`/api/schedules/${id}`, { method: "DELETE" });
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

export function fetchSocialOverview() {
  return request("/api/social/overview");
}

export function nudgeFriend(friendId, message = null) {
  return request(`/api/social/nudge/${friendId}`, {
    method: "POST",
    body: JSON.stringify(message ? { message } : {}),
  });
}
