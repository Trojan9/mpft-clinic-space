import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ApiError, setSessionExpiryListener, setUnauthorisedListener } from "../api/client";
import { authApi } from "../api/endpoints";
import type { User } from "../api/types";

type AuthState =
  | { status: "loading"; user: null }
  /** Why the user is signed out: never signed in, the session ended, or they chose to sign out. */
  | { status: "signed-out"; user: null; reason: "none" | "expired" | "signed-out" }
  | { status: "signed-in"; user: User };

interface AuthContextValue {
  state: AuthState;
  /** When the server will end the session if nothing else happens. Null when signed out or not yet known. */
  sessionEndsAt: Date | null;
  signIn: (username: string, password: string) => Promise<User>;
  signOut: () => Promise<void>;
  /** Asks the API to renew the session (any signed-in call renews it once half the idle time has passed). */
  extendSession: () => Promise<void>;
  /** Treats the session as ended: clears cached data and sends the user to sign in again. */
  expireSession: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [state, setState] = useState<AuthState>({ status: "loading", user: null });
  const [sessionEndsAt, setSessionEndsAt] = useState<Date | null>(null);

  useEffect(() => {
    setSessionExpiryListener(setSessionEndsAt);
    return () => setSessionExpiryListener(null);
  }, []);

  const expireSession = useCallback(() => {
    queryClient.clear();
    setSessionEndsAt(null);
    setState({ status: "signed-out", user: null, reason: "expired" });
  }, [queryClient]);

  // On load, ask the API who we are. The session cookie is HttpOnly, so this is the only way to know.
  useEffect(() => {
    let cancelled = false;
    authApi
      .me()
      .then((user) => !cancelled && setState({ status: "signed-in", user }))
      .catch(() => !cancelled && setState({ status: "signed-out", user: null, reason: "none" }));
    return () => {
      cancelled = true;
    };
  }, []);

  // Any 401 from the API means the session ended (timed out, or the account was disabled).
  useEffect(() => {
    setUnauthorisedListener(expireSession);
    return () => setUnauthorisedListener(null);
  }, [expireSession]);

  const signIn = useCallback(async (username: string, password: string) => {
    const user = await authApi.login(username, password);
    queryClient.clear();
    setState({ status: "signed-in", user });
    return user;
  }, [queryClient]);

  const signOut = useCallback(async () => {
    try {
      await authApi.logout();
    } catch (error) {
      if (!(error instanceof ApiError)) throw error;
    } finally {
      queryClient.clear();
      setSessionEndsAt(null);
      setState({ status: "signed-out", user: null, reason: "signed-out" });
    }
  }, [queryClient]);

  const extendSession = useCallback(async () => {
    try {
      await authApi.me(); // The response carries the new end time.
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) expireSession();
      else throw error;
    }
  }, [expireSession]);

  const value = useMemo(
    () => ({ state, sessionEndsAt, signIn, signOut, extendSession, expireSession }),
    [state, sessionEndsAt, signIn, signOut, extendSession, expireSession],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
}

/** The signed-in user. Only use inside routes protected by RequireRole. */
export function useCurrentUser(): User {
  const { state } = useAuth();
  if (state.status !== "signed-in") throw new Error("No signed-in user");
  return state.user;
}
