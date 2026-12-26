export const ROLL_LOG = "[data-roll-area]";
const ROWS_WORTH_COVERING = 50;

const CONTROL_IN_DIALOG = '[role="dialog"] :is(a, button, input, select)';
const FEED = "[data-roll-scroll]";
const TAB_STOP = '[tabindex="0"]';
const TAB_STOPS_AT_BUTTONS = "requestIdleCallback" in globalThis;

function isInSelection(log: HTMLElement): boolean {
  const selection = document.getSelection();
  return selection?.isCollapsed === false && selection.containsNode(log, true);
}

function besideOnTheWay(from: Element, top: Element): Element[] {
  const beside: Element[] = [];
  for (let el = from; el !== top && el.parentElement; el = el.parentElement) {
    beside.push(...[...el.parentElement.children].filter((other) => other !== el));
  }
  return beside;
}

export function isLogWorthCovering(): boolean {
  const rows = document.querySelectorAll(`${ROLL_LOG} [role="treeitem"]`);
  return rows.length > ROWS_WORTH_COVERING;
}

export function coverLog(): (() => void) | undefined {
  const log = document.querySelector<HTMLElement>(ROLL_LOG);
  if (log === null) return undefined;
  const listening = new AbortController();
  const { signal } = listening;
  const sealed = new Set<HTMLElement>();

  const seal = () => {
    log.inert = true;
    log.removeAttribute("aria-hidden");
  };
  const sealAllButRows = () => {
    const feed = log.querySelector<HTMLElement>(FEED);
    if (!feed) {
      seal();
      return;
    }
    const reachable = [...besideOnTheWay(feed, log), ...feed.querySelectorAll(TAB_STOP)];
    for (const el of reachable) {
      if (el instanceof HTMLElement && !el.inert) {
        el.inert = true;
        sealed.add(el);
      }
    }
    feed.tabIndex = -1;
  };
  const cover = () => {
    if (log.inert) return;
    if (isInSelection(log)) seal();
    else if (!log.contains(document.activeElement)) log.setAttribute("aria-hidden", "true");
  };
  const sealBeforeTab = ({ key, code }: KeyboardEvent) => {
    if (key !== "Tab" && code !== "Tab") return;
    if (!TAB_STOPS_AT_BUTTONS) sealAllButRows();
    else if (document.activeElement?.matches(CONTROL_IN_DIALOG) !== true) seal();
  };

  cover();
  log.addEventListener("focusout", cover, { signal });
  log.addEventListener("focusin", seal, { signal });
  document.addEventListener("selectionchange", cover, { signal });
  document.addEventListener("keydown", sealBeforeTab, { capture: true, signal });
  window.addEventListener("blur", seal, { signal });
  return () => {
    listening.abort();
    log.inert = false;
    for (const el of sealed) el.inert = false;
    log.querySelector(FEED)?.removeAttribute("tabindex");
    log.removeAttribute("aria-hidden");
  };
}
