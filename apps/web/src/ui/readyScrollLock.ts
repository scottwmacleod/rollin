const GUARD_ID = "ui-sdk-scroll-guard";
const GUARD_RULE =
  "@layer ui-sdk { [data-scroll-guard], [data-scroll-guard] * { overscroll-behavior: contain } }";

function addScrollGuard(): void {
  if (document.querySelector(`#${GUARD_ID}`)) return;
  const style = document.createElement("style");
  style.id = GUARD_ID;
  style.textContent = GUARD_RULE;
  document.head.prepend(style);
}

function restyleRoot(): void {
  const root = document.documentElement;
  const was = root.style.zIndex;
  root.style.zIndex = was === "1" ? "0" : "1";
  root.getBoundingClientRect();
  root.style.zIndex = was;
}

export function readyScrollLock(): void {
  addScrollGuard();
  restyleRoot();
}
