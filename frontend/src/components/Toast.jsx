import { useCallback, useEffect, useRef } from "react";
import "./Toast.css";

const ICONS = {
  success: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="m5 12 4 4L19 6" />
    </svg>
  ),
  error: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 8v5M12 17h.01" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  ),
  info: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M12 11v6M12 7h.01" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  ),
};

const Toast = ({ message, duration, type = "info", onClose }) => {
  const toastRef = useRef(null);
  const progressRef = useRef(null);
  const previousFocusRef = useRef(null);
  const onCloseRef = useRef(onClose);
  const timerRef = useRef(null);
  const remainingTimeRef = useRef(duration);
  const timerStartedAtRef = useRef(null);
  const interactionsRef = useRef(new Set());

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const close = useCallback((restoreFocus = false) => {
    window.clearTimeout(timerRef.current);
    toastRef.current?.hidePopover();
    onCloseRef.current();

    if (restoreFocus) {
      previousFocusRef.current?.focus();
    }
  }, []);

  const startTimer = useCallback(() => {
    if (remainingTimeRef.current <= 0) {
      close();
      return;
    }

    timerStartedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(() => close(), remainingTimeRef.current);
  }, [close]);

  const pauseTimer = useCallback((interaction) => {
    interactionsRef.current.add(interaction);
    if (progressRef.current) progressRef.current.style.animationPlayState = "paused";
    if (timerRef.current === null) return;

    window.clearTimeout(timerRef.current);
    timerRef.current = null;
    remainingTimeRef.current -= Date.now() - timerStartedAtRef.current;
  }, []);

  const resumeTimer = useCallback(
    (interaction) => {
      interactionsRef.current.delete(interaction);
      if (interactionsRef.current.size === 0) {
        if (progressRef.current) progressRef.current.style.animationPlayState = "running";
        if (timerRef.current === null) startTimer();
      }
    },
    [startTimer],
  );

  useEffect(() => {
    previousFocusRef.current = document.activeElement;
    toastRef.current?.showPopover();
    startTimer();

    return () => window.clearTimeout(timerRef.current);
  }, [startTimer]);

  return (
    <div className="toast-region" role="region" aria-label="Notificações">
      <div
        ref={toastRef}
        className={`toast toast-${type}`}
        popover="manual"
        style={{ "--toast-duration": `${duration}ms` }}
        onMouseEnter={() => pauseTimer("pointer")}
        onMouseLeave={() => resumeTimer("pointer")}
        onFocus={() => pauseTimer("focus")}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) resumeTimer("focus");
        }}>
        <span className="toast-icon">{ICONS[type] || ICONS.info}</span>
        <p role={type === "error" ? "alert" : "status"}>{message}</p>
        <button type="button" className="toast-close" onClick={() => close(true)} aria-label="Fechar notificação">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <path d="m6 6 12 12M18 6 6 18" />
          </svg>
        </button>
        <span ref={progressRef} className="toast-progress" aria-hidden="true" />
      </div>
    </div>
  );
};

export default Toast;
