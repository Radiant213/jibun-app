import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import {
  API_URL,
  clearToken,
  fetchMe,
  getToken,
  savePushToken,
  saveToken,
  setOnUnauthorized,
} from "./api";

WebBrowser.maybeCompleteAuthSession();

const AuthContext = createContext(null);

function extractQueryParams(url) {
  if (!url || typeof url !== "string") return {};
  try {
    const parsed = Linking.parse(url);
    if (parsed?.queryParams && Object.keys(parsed.queryParams).length > 0) {
      return parsed.queryParams;
    }
  } catch {
    // Fallback parsing manual di bawah
  }
  const idx = url.indexOf("?");
  if (idx === -1) return {};
  const params = {};
  const qs = url.slice(idx + 1).split("#")[0];
  for (const part of qs.split("&")) {
    if (!part) continue;
    const eq = part.indexOf("=");
    const k = decodeURIComponent(eq >= 0 ? part.slice(0, eq) : part);
    const v = decodeURIComponent(eq >= 0 ? part.slice(eq + 1) : "");
    params[k] = v;
  }
  return params;
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const handledUrlRef = useRef("");

  const logout = useCallback(async () => {
    try {
      const token = await getToken();
      if (token) await savePushToken(null);
    } catch {
      // Abaikan jika token sudah kedaluwarsa atau offline
    }
    await clearToken();
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = await getToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return null;
    }
    try {
      const me = await fetchMe();
      setUser(me);
      return me;
    } catch {
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const applySession = useCallback(async (token, nextUser) => {
    await saveToken(token);
    setUser(nextUser);
    setLoading(false);
  }, []);

  const completeGoogleCallbackUrl = useCallback(async (url) => {
    if (!url || !url.includes("auth-callback")) return null;
    if (handledUrlRef.current === url) return null;

    const params = extractQueryParams(url);
    if (params.error) {
      throw new Error("Autentikasi Google dibatalkan atau gagal.");
    }
    const token = typeof params.token === "string" ? params.token.trim() : "";
    if (!token) {
      throw new Error("Token autentikasi Google tidak ditemukan.");
    }

    handledUrlRef.current = url;
    await saveToken(token);
    try {
      const me = await fetchMe();
      setUser(me);
      setLoading(false);
      return me;
    } catch (err) {
      await clearToken();
      throw err;
    }
  }, []);

  useEffect(() => {
    setOnUnauthorized(() => setUser(null));
    refreshUser();
  }, [refreshUser]);

  // Fallback listener jika browser eksternal membuka ulang aplikasi lewat jibun://auth-callback
  useEffect(() => {
    const sub = Linking.addEventListener("url", ({ url }) => {
      completeGoogleCallbackUrl(url).catch(() => {
        // Error tetap ditangani di pemanggil openAuthSessionAsync jika aktif
      });
    });
    return () => sub.remove();
  }, [completeGoogleCallbackUrl]);

  const loginWithGoogle = useCallback(async () => {
    handledUrlRef.current = "";
    const startUrl = `${API_URL}/api/auth/google/mobile-start`;
    const redirectUrl = "jibun://auth-callback";

    const result = await WebBrowser.openAuthSessionAsync(startUrl, redirectUrl);
    if (result.type === "success" && result.url) {
      const me = await completeGoogleCallbackUrl(result.url);
      return { ok: true, user: me };
    }

    if (result.type === "cancel" || result.type === "dismiss") {
      return { cancelled: true };
    }

    throw new Error("Gagal menyelesaikan proses login Google.");
  }, [completeGoogleCallbackUrl]);

  return (
    <AuthContext.Provider
      value={{ user, setUser, loading, refreshUser, applySession, loginWithGoogle, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth harus dipakai di dalam AuthProvider");
  return ctx;
}
