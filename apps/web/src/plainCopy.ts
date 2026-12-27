const LOG = '[role="tree"]';

function isTyping(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest("input, textarea") !== null;
}

function copyPlain(event: ClipboardEvent): void {
  const selection = document.getSelection();
  const log = document.querySelector(LOG);
  if (isTyping(event.target) || selection === null || selection.isCollapsed) return;
  if (log === null || !selection.containsNode(log, true)) return;
  event.clipboardData?.setData("text/plain", selection.toString());
  event.preventDefault();
}

export function copyRollsAsPlainText(): () => void {
  document.addEventListener("copy", copyPlain);
  return () => {
    document.removeEventListener("copy", copyPlain);
  };
}
