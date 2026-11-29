import { useEffect, useId, useRef } from "react";
import { announcedTimeLeft, formatTimeLeft } from "../lib/timeLeft";
import { Button } from "./Button";

interface SessionTimeoutDialogProps {
  secondsLeft: number;
  atLimit: boolean;
  extending: boolean;
  onStaySignedIn: () => void;
  onSignOut: () => void;
}

/**
 * Warns that the session is about to end, following the DWP "Manage a session timeout" and Home Office
 * "Help users to manage a service timing out" patterns (the NHS service manual has none of its own).
 *
 * - A modal alert dialog: focus moves to it on open and returns to where it was on close. The page
 *   behind is made inert by the Layout, so keyboard and screen reader users stay in the dialog.
 * - The visible countdown updates every second. Screen readers hear it every 30 seconds, through a
 *   live region, rather than every second.
 * - Escape means "stay signed in", the safe choice.
 */
export function SessionTimeoutDialog({ secondsLeft, atLimit, extending, onStaySignedIn, onSignOut }: SessionTimeoutDialogProps) {
  const headingId = useId();
  const descriptionId = useId();
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    headingRef.current?.focus();
    return () => previouslyFocused?.focus();
  }, []);

  useEffect(() => {
    if (atLimit) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      onStaySignedIn();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [atLimit, onStaySignedIn]);

  const timeLeft = formatTimeLeft(secondsLeft);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={headingId}
        aria-describedby={descriptionId}
        className="w-full max-w-[540px] rounded border-t-8 border-nhs-blue bg-white p-6 shadow-lg sm:p-8"
      >
        <h2 id={headingId} ref={headingRef} tabIndex={-1} className="nhs-heading-m mt-0 outline-none">
          {atLimit ? "You need to sign in again soon" : "You're about to be signed out"}
        </h2>

        <div id={descriptionId}>
          {atLimit ? (
            <p className="mb-4">
              You've been signed in for the maximum time, so we can't keep you signed in. We'll sign you out in{" "}
              <strong>{timeLeft}</strong>. Submit or note anything you need first.
            </p>
          ) : (
            <p className="mb-4">
              For your security, we'll sign you out in <strong>{timeLeft}</strong> if you do nothing.
            </p>
          )}
          <p className="mb-4">Anything you have not submitted will be lost.</p>
        </div>

        {/* Spoken every 30 seconds, not every second. */}
        <p className="sr-only" aria-live="polite" aria-atomic="true">
          {`You'll be signed out in ${announcedTimeLeft(secondsLeft)}.`}
        </p>

        <div className="flex flex-col gap-x-6 sm:flex-row sm:items-baseline">
          {atLimit ? null : (
            <Button onClick={onStaySignedIn} disabled={extending}>
              Stay signed in
            </Button>
          )}
          <Button variant={atLimit ? "primary" : "secondary"} onClick={onSignOut}>
            Sign out
          </Button>
        </div>
      </div>
    </div>
  );
}
