/** A segmented control. */
export interface Segmented<T extends string | number> {
  el: HTMLElement;
  /** Press the button for `value` and call `onChange`. */
  select: (value: T) => void;
  /** Press the button for `value` without calling `onChange`. */
  mark: (value: T) => void;
}

export function segmented<T extends string | number>(
  label: string,
  items: Array<[string, T]>,
  current: T,
  onChange: (v: T) => void,
  className = 'seg',
): Segmented<T> {
  const wrap = document.createElement('div');
  wrap.className = className;
  wrap.setAttribute('role', 'group');
  wrap.setAttribute('aria-label', label);
  const buttons = items.map(([text, value]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.setAttribute('aria-pressed', String(value === current));
    wrap.appendChild(b);
    return { b, value };
  });
  const mark = (v: T): void => {
    for (const x of buttons) x.b.setAttribute('aria-pressed', String(x.value === v));
  };
  const select = (v: T): void => {
    mark(v);
    onChange(v);
  };
  for (const x of buttons) {
    x.b.addEventListener('click', () => {
      select(x.value);
    });
  }
  return { el: wrap, select, mark };
}
