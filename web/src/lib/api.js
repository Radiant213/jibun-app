const rawApiUrl = (import.meta.env.VITE_API_URL ?? "http://localhost:8080").trim();
const API_URL = rawApiUrl.replace(/\/+$/, "").replace(/\/api$/, "");
const TOKEN_KEY = "jibun:token";
const USER_KEY = "jibun:user";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  if (user?.name) {
    localStorage.setItem("jibun:profile_name", JSON.stringify(user.name));
  }
  window.dispatchEvent(new Event("jibun:profile-change"));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  window.dispatchEvent(new Event("jibun:profile-change"));
}

export function syncUserStats(stats) {
  if (!stats || typeof stats.total_xp !== "number") return;
  const user = getStoredUser();
  if (!user) return;
  const updated = {
    ...user,
    total_xp: stats.total_xp,
    current_streak: stats.current_streak,
    longest_streak: stats.longest_streak ?? user.longest_streak,
    streak_freezes: stats.streak_freezes ?? user.streak_freezes,
  };
  localStorage.setItem(USER_KEY, JSON.stringify(updated));
  window.dispatchEvent(new Event("jibun:profile-change"));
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
    clearAuthSession();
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

export function fetchCalendarToday() {
  return request("/api/calendar/today");
}

export function checkHealth() {
  return request("/api/health");
}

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
  return request(`/api/habits/${id}`, {
    method: "DELETE",
  });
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

// --- Focus Shield ---
export function fetchFocusShield() {
  return request("/api/focus-shield");
}

export function resetFocusShield(label = null) {
  return request("/api/focus-shield/reset", {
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

// --- Health & Daily Check-in ---
export function fetchHealthSummary() {
  return request("/api/health/summary");
}

export function upsertHealthCheckin(payload) {
  return request("/api/health/checkin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
