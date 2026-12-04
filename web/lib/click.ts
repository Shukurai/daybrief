import type { MouseEvent } from "react";

/** A plain click opens the story on this page; with a modifier key the link still goes to the outlet. */
export function inPage(open: () => void) {
  return (event: MouseEvent) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    open();
  };
}
