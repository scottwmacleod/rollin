const HOST = "/_sm";
const QUEUED_METHODS = ["capture", "captureException", "register"];

let started = false;

function optedOut() {
  return (
    navigator.globalPrivacyControl === true ||
    navigator.doNotTrack === "1" ||
    window.doNotTrack === "1"
  );
}

export function startPostHog({ token, product, options = {} }) {
  if (started || optedOut()) return;
  started = true;

  const q = (window.posthog = []);
  for (const m of QUEUED_METHODS) q[m] = (...args) => q.push([m, ...args]);
  q._i = [];
  q.__SV = 1;
  q.register({ product });

  const queueError = (error) => window.posthog === q && q.captureException(error);
  addEventListener("error", (e) => queueError(e.error));
  addEventListener("unhandledrejection", (e) => queueError(e.reason));

  let loaded = false;
  const load = () => {
    if (loaded) return;
    loaded = true;
    for (const e of ["pointerdown", "keydown"]) removeEventListener(e, load, true);
    q._i.push([
      token,
      {
        api_host: HOST,
        ui_host: "https://us.posthog.com",
        persistence: "localStorage",
        person_profiles: "identified_only",
        capture_pageview: "history_change",
        session_recording: { maskAllInputs: true },
        capture_exceptions: true,
        capture_performance: { web_vitals: true },
        ...options,
      },
      "posthog",
    ]);
    const s = document.createElement("script");
    s.async = true;
    s.crossOrigin = "anonymous";
    s.src = `${HOST}/static/array.js`;
    document.head.append(s);
  };

  for (const e of ["pointerdown", "keydown"])
    addEventListener(e, load, { capture: true, once: true, passive: true });
  const idle = () =>
    window.requestIdleCallback
      ? requestIdleCallback(load, { timeout: 3000 })
      : setTimeout(load, 1);
  if (document.readyState === "complete") idle();
  else addEventListener("load", idle, { once: true });
}

export function captureException(error, properties) {
  window.posthog?.captureException(error, properties);
}

export function capture(event, properties) {
  window.posthog?.capture(event, properties);
}
