import { useEffect } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";
import CommandPalette from "./components/CommandPalette";
import Nav from "./components/Nav";
import { fetchMe, getToken } from "./lib/api";
import CalendarPage from "./pages/CalendarPage";
import DashboardPage from "./pages/DashboardPage";
import FinancePage from "./pages/FinancePage";
import FocusShieldPage from "./pages/FocusShieldPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import GoalsPage from "./pages/GoalsPage";
import HealthPage from "./pages/HealthPage";
import LoginPage from "./pages/LoginPage";
import NotesPage from "./pages/NotesPage";
import RegisterPage from "./pages/RegisterPage";
import SchedulePage from "./pages/SchedulePage";
import SettingsPage from "./pages/SettingsPage";
import SnbtPage from "./pages/SnbtPage";
import SocialPage from "./pages/SocialPage";
import TasksPage from "./pages/TasksPage";
import WorkoutPage from "./pages/WorkoutPage";

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";

function RequireAuth({ children }) {
  const token = getToken();

  useEffect(() => {
    if (!token) return;
    fetchMe()
      .then((user) => {
        if (user) {
          localStorage.setItem("jibun:user", JSON.stringify(user));
          window.dispatchEvent(new Event("jibun:profile-change"));
        }
      })
      .catch(() => {
        /* 401 sudah ditangani otomatis di api.js */
      });
  }, [token]);

  if (!token) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen">
      <Nav />
      <CommandPalette />
      <main className="mx-auto max-w-6xl px-4 pb-28 pt-6 md:ml-64 md:max-w-none md:px-8 md:pb-10 md:pt-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}

function GuestOnly({ children }) {
  if (getToken()) {
    return <Navigate to="/" replace />;
  }
  return children;
}

export default function App() {
  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID}>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
          <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
          <Route path="/forgot-password" element={<GuestOnly><ForgotPasswordPage /></GuestOnly>} />

          <Route path="/" element={<RequireAuth><DashboardPage /></RequireAuth>} />
          <Route path="/health" element={<RequireAuth><HealthPage /></RequireAuth>} />
          <Route path="/focus-shield" element={<RequireAuth><FocusShieldPage /></RequireAuth>} />
          <Route path="/calendar" element={<RequireAuth><CalendarPage /></RequireAuth>} />
          <Route path="/tasks" element={<RequireAuth><TasksPage /></RequireAuth>} />
          <Route path="/snbt" element={<RequireAuth><SnbtPage /></RequireAuth>} />
          <Route path="/finance" element={<RequireAuth><FinancePage /></RequireAuth>} />
          <Route path="/schedule" element={<RequireAuth><SchedulePage /></RequireAuth>} />
          <Route path="/goals" element={<RequireAuth><GoalsPage /></RequireAuth>} />
          <Route path="/workout" element={<RequireAuth><WorkoutPage /></RequireAuth>} />
          <Route path="/notes" element={<RequireAuth><NotesPage /></RequireAuth>} />
          <Route path="/social" element={<RequireAuth><SocialPage /></RequireAuth>} />
          <Route path="/settings" element={<RequireAuth><SettingsPage /></RequireAuth>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </GoogleOAuthProvider>
  );
}
