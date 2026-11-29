import { useCallback, useEffect, useState } from "react";
import { useAuth } from "./AuthContext";

/** Show the warning this many seconds before the session ends (at least 2 minutes, per DWP and Home Office guidance). */
export const WARNING_SECONDS = 120;

export interface SessionTimeout {
  /** True while the warning should be shown. */
  open: boolean;
  /** Whole seconds until the session ends. */
  secondsLeft: number;
  /** True when "Stay signed in" did not move the end time: the 8-hour absolute limit has been reached. */
  atLimit: boolean;
  /** True while the renewal request is in flight. */
  extending: boolean;
  staySignedIn: () => Promise<void>;
}

/**
 * Tracks the session end time reported by the API and drives the timeout warning
 * (WCAG 2.2 SC 2.2.1 Timing Adjustable: warn before a time limit and let people extend it).
 * When the time runs out, the session is ended here too, so the user goes to sign in straight away
 * instead of finding out on their next click.
 */
export function useSessionTimeout(): SessionTimeout {
  const { state, sessionEndsAt, extendSession, expireSession } = useAuth();
  const signedIn = state.status === "signed-in";
  const [now, setNow] = useState(() => Date.now());
  const [stayRequested, setStayRequested] = useState(false);
  const [extending, setExtending] = useState(false);

  // Tick once a second while there is a session to watch.
  useEffect(() => {
    if (!signedIn || !sessionEndsAt) return;
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [signedIn, sessionEndsAt]);

  const secondsLeft = sessionEndsAt ? Math.ceil((sessionEndsAt.getTime() - now) / 1000) : Number.POSITIVE_INFINITY;
  const open = signedIn && sessionEndsAt !== null && secondsLeft <= WARNING_SECONDS;

  useEffect(() => {
    if (signedIn && sessionEndsAt && secondsLeft <= 0) expireSession();
  }, [signedIn, sessionEndsAt, secondsLeft, expireSession]);

  // Forget an earlier "stay signed in" once the warning closes.
  useEffect(() => {
    if (!open) setStayRequested(false);
  }, [open]);

  const staySignedIn = useCallback(async () => {
    setExtending(true);
    try {
      await extendSession();
      setNow(Date.now());
      setStayRequested(true);
    } finally {
      setExtending(false);
    }
  }, [extendSession]);

  return {
    open,
    secondsLeft: Number.isFinite(secondsLeft) ? Math.max(0, secondsLeft) : 0,
    atLimit: open && stayRequested,
    extending,
    staySignedIn,
  };
}
