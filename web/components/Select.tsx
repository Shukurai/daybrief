"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";

type Option = { value: string; label: string };

type Props = {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
};

/**
 * A drop-down list that can be styled, unlike the menu of a native <select>.
 * Follows the ARIA listbox pattern: arrows, Home / End, first letter, Enter, Escape.
 */
export default function Select({ label, value, options, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [alignEnd, setAlignEnd] = useState(false);
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLUListElement>(null);
  const selected = Math.max(0, options.findIndex((option) => option.value === value));

  const show = () => {
    setActive(selected);
    setAlignEnd(false);
    setOpen(true);
  };

  const close = () => {
    setOpen(false);
    button.current?.focus();
  };

  const choose = (index: number) => {
    onChange(options[index].value);
    close();
  };

  useEffect(() => {
    if (!open || !menu.current) return;
    menu.current.focus({ preventScroll: true });
    // Open towards the left if the menu would leave the window on the right.
    if (menu.current.getBoundingClientRect().right > document.documentElement.clientWidth - 8) {
      setAlignEnd(true);
    }
  }, [open]);

  useEffect(() => {
    // Scroll only inside the menu, never the page.
    const list = menu.current;
    const item = list?.children[active] as HTMLElement | undefined;
    if (!open || !list || !item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    const bottom = item.offsetTop + item.offsetHeight - list.clientHeight;
    if (bottom > list.scrollTop) list.scrollTop = bottom;
  }, [open, active]);

  const onKey = (event: KeyboardEvent) => {
    if (event.key === "Tab") return setOpen(false);
    event.preventDefault();
    event.stopPropagation(); // keep the page's own shortcuts quiet while choosing
    const last = options.length - 1;
    if (event.key === "ArrowDown") setActive(Math.min(active + 1, last));
    else if (event.key === "ArrowUp") setActive(Math.max(active - 1, 0));
    else if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(last);
    else if (event.key === "Enter" || event.key === " ") choose(active);
    else if (event.key === "Escape") close();
    else if (event.key.length === 1) {
      const letter = event.key.toLocaleLowerCase();
      for (let step = 1; step <= options.length; step++) {
        const index = (active + step) % options.length;
        if (options[index].label.toLocaleLowerCase().startsWith(letter)) return setActive(index);
      }
    }
  };

  return (
    <div
      className="select"
      ref={root}
      onBlur={(event) => {
        if (!root.current?.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label}: ${options[selected]?.label}`}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => (open ? close() : show())}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            show();
          }
        }}
      >
        {options[selected]?.label}
      </button>
      {open && (
        <ul
          ref={menu}
          className={alignEnd ? "menu end" : "menu"}
          role="listbox"
          tabIndex={-1}
          aria-label={label}
          aria-activedescendant={`${id}-${active}`}
          onKeyDown={onKey}
        >
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === selected}
              className={index === active ? "active" : undefined}
              onMouseEnter={() => setActive(index)}
              onClick={() => choose(index)}
            >
              {option.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
