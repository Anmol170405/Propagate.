import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { fetchCurrentUser, login as apiLogin, loginGuest, logout as apiLogout } from "../api/client.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    let current = await fetchCurrentUser().catch(() => null);
    // If not authenticated, automatically establish a guest session
    // so any visitor or guest account can immediately use every single feature.
    if (!current) {
      current = await loginGuest().catch(() => null);
    }
    setUser(current);
    return current;
  }, []);

  useEffect(() => {
    refresh().finally(() => setLoading(false));
  }, [refresh]);

  const login = useCallback(
    async (credentials) => {
      const loggedInUser = await apiLogin(credentials);
      setUser(loggedInUser);
      return loggedInUser;
    },
    [],
  );

  const loginAsGuest = useCallback(async () => {
    const guestUser = await loginGuest();
    setUser(guestUser);
    return guestUser;
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiLogout();
    } finally {
      setUser(null);
    }
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, loginAsGuest, logout, refresh, setUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
