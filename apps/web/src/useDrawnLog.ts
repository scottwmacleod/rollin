import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { KeyboardEvent, Ref, RefObject } from "react";

import { allDrawn, drawnAfter, drawsUnasked, newestDrawn, olderDrawn, rowValue } from "./drawnLog";
import type { Entry } from "./Result";
import { createTreeController } from "./ui";

const ROW = '[role="treeitem"]';
const SCROLL_REST_MS = 150;
const RETRY_MS = 50;

interface Drawing {
  from: number;
  grewAbove: (el: HTMLElement) => boolean;
  controller: ReturnType<typeof createTreeController>;
  reachUp: (event: KeyboardEvent) => void;
}

export interface RollLogHandle {
  focus: () => boolean;
}

function whenIdle(run: () => void): () => void {
  if ("requestIdleCallback" in globalThis) {
    const idle = requestIdleCallback(run);
    return () => {
      cancelIdleCallback(idle);
    };
  }
  const timer = setTimeout(run, RETRY_MS);
  return () => {
    clearTimeout(timer);
  };
}

export function useDrawnLog(
  entries: Entry[],
  scroller: RefObject<HTMLElement | null>,
  handle: Ref<RollLogHandle>,
): Drawing {
  const controller = useMemo(() => createTreeController(), []);
  const [drawn, setDrawn] = useState(() => newestDrawn(entries));
  const oldest = useRef<Element | null>(null);
  const touching = useRef(false);
  const movedAt = useRef(0);
  const ownTop = useRef(-1);
  const ownHeight = useRef(-1);

  let shown = drawn;
  if (drawn.entries !== entries) {
    shown = drawnAfter(drawn, entries);
    setDrawn(shown);
  }
  const { from } = shown;
  const filling = from > 0;

  useLayoutEffect(() => {
    const el = scroller.current;
    const before = oldest.current;
    const now = el?.querySelector(ROW) ?? null;
    oldest.current = now;
    if (!el || !now || before?.isConnected !== true || before === now) return;
    const grew = before.getBoundingClientRect().top - now.getBoundingClientRect().top;
    if (grew <= 0) return;
    el.scrollBy({ top: grew, behavior: "instant" });
    ownTop.current = el.scrollTop;
    ownHeight.current = el.scrollHeight;
  });

  useLayoutEffect(() => {
    const el = scroller.current;
    let frame = 0;
    if (filling) {
      el?.toggleAttribute("data-filling", true);
    } else {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          el?.toggleAttribute("data-filling", false);
        });
      });
    }
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [filling, scroller]);

  useEffect(() => {
    const el = scroller.current;
    const listening = new AbortController();
    if (el && filling) {
      const options = { passive: true, signal: listening.signal };
      const touch = (event: TouchEvent) => {
        touching.current = event.touches.length > 0;
      };
      el.addEventListener(
        "scroll",
        () => {
          if (el.scrollTop !== ownTop.current) movedAt.current = performance.now();
        },
        options,
      );
      el.addEventListener("touchstart", touch, options);
      el.addEventListener("touchend", touch, options);
      el.addEventListener("touchcancel", touch, options);
    }
    return () => {
      touching.current = false;
      listening.abort();
    };
  }, [filling, scroller]);

  useEffect(() => {
    const el = scroller.current;
    let stop: (() => void) | null = null;
    function step() {
      if (!el) return;
      if (el.scrollTop > el.clientHeight && !drawsUnasked(shown)) {
        el.addEventListener("scroll", step, { once: true, passive: true });
        stop = () => {
          el.removeEventListener("scroll", step);
        };
        return;
      }
      const rest = el.scrollTop === 0 ? 0 : movedAt.current + SCROLL_REST_MS - performance.now();
      if (!touching.current && rest <= 0) {
        setDrawn(olderDrawn);
        return;
      }
      const timer = setTimeout(step, Math.max(rest, RETRY_MS));
      stop = () => {
        clearTimeout(timer);
      };
    }
    if (filling) stop = whenIdle(step);
    return () => {
      stop?.();
    };
  }, [shown, filling, scroller]);

  const grewAbove = useCallback((el: HTMLElement) => {
    const grew = el.scrollHeight === ownHeight.current;
    ownHeight.current = -1;
    return grew;
  }, []);

  function focusEntry(index: number) {
    const entry = entries[index];
    if (entry) controller.focus(rowValue(entry));
  }

  useImperativeHandle(handle, () => ({
    focus: () => {
      if (filling && scroller.current?.querySelector(ROW)?.getAttribute("tabindex") === "0") {
        setDrawn(allDrawn);
        focusEntry(0);
      } else {
        controller.focus();
      }
      return entries.length > 0;
    },
  }));

  function reachUp(event: KeyboardEvent) {
    if (!filling || event.altKey || !["Home", "ArrowUp"].includes(event.key)) return;
    const home = event.key === "Home";
    const onOldest = document.activeElement === scroller.current?.querySelector(ROW);
    setDrawn(home ? allDrawn : olderDrawn);
    if (!home && !onOldest) return;
    event.preventDefault();
    event.stopPropagation();
    focusEntry(home ? 0 : from - 1);
  }

  return {
    from,
    grewAbove,
    controller,
    reachUp,
  };
}
