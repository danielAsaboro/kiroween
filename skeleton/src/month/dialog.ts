/**
 * A modal drawer for the month board: a labelled dialog that traps focus, closes
 * on Esc and on its button, locks the board behind it and gives focus back to
 * where it was opened from. The board is rebuilt on every change, so the opener
 * is found again by a selector when the old one is gone.
 */
const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])';

export interface MonthDialog {
  close(): void;
}

export interface DialogOptions {
  host: HTMLElement;
  title: string;
  /** The close button's accessible name. */
  closeName: string;
  /** The element that opened the dialog, and a selector to find it again after a repaint. */
  opener: HTMLElement | null;
  openerSelector: string;
  onClose: () => void;
  fill: (body: HTMLElement) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (className !== undefined) e.className = className;
  if (text !== undefined) e.textContent = text;
  return e;
}

export function openDialog(o: DialogOptions): MonthDialog {
  const { host } = o;
  const layer = el('div', 'evx');
  const backdrop = el('div', 'evx-back evx-back--drawer');
  const dialog = el('section', 'evx-dlg evx-dlg--drawer');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.tabIndex = -1;
  const id = `month-dialog-${Math.random().toString(36).slice(2, 8)}`;
  dialog.setAttribute('aria-labelledby', id);
  const head = el('header', 'evx-head');
  const h = el('h2', undefined, o.title);
  h.id = id;
  const x = el('button', 'evx-close', 'Close');
  x.type = 'button';
  x.setAttribute('aria-label', o.closeName);
  head.append(h, x);
  const body = el('div', 'evx-body');
  dialog.append(head, body);
  backdrop.appendChild(dialog);
  layer.appendChild(backdrop);
  o.fill(body);

  // Nothing behind the dialog can be reached.
  const locked: Element[] = [];
  for (const c of Array.from(host.children)) {
    if (c.hasAttribute('inert')) continue;
    c.setAttribute('inert', '');
    locked.push(c);
  }
  host.appendChild(layer);
  let closed = false;

  function close(): void {
    if (closed) return;
    closed = true;
    layer.remove();
    for (const c of locked) c.removeAttribute('inert');
    o.onClose();
    const again =
      o.opener !== null && o.opener.isConnected
        ? o.opener
        : host.querySelector<HTMLElement>(o.openerSelector);
    const back = again ?? host;
    if (back === host && !host.hasAttribute('tabindex')) host.setAttribute('tabindex', '-1');
    back.focus();
  }

  layer.addEventListener('keydown', (ev) => {
    // The board's own keys stay out of a dialog.
    ev.stopPropagation();
    if (ev.key === 'Escape') {
      ev.preventDefault();
      close();
      return;
    }
    if (ev.key !== 'Tab') return;
    const items = Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (items.length === 0) {
      ev.preventDefault();
      return;
    }
    const first = items[0] as HTMLElement;
    const last = items[items.length - 1] as HTMLElement;
    const active = document.activeElement;
    if (ev.shiftKey && (active === first || !dialog.contains(active))) {
      ev.preventDefault();
      last.focus();
    } else if (!ev.shiftKey && (active === last || !dialog.contains(active))) {
      ev.preventDefault();
      first.focus();
    }
  });
  backdrop.addEventListener('mousedown', (e) => {
    if (e.target === backdrop) close();
  });
  x.addEventListener('click', close);
  x.focus();
  return { close };
}
