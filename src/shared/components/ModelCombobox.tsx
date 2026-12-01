import { useId, useRef, useState } from "react";

interface Props {
  value: string;
  options: string[];
  onChange: (value: string) => void;
  placeholder?: string;
  // Labels the empty value as an option of its own (e.g. "None — no sketches").
  emptyLabel?: string;
  // Shown next to a listed option, e.g. which one is the default.
  optionNote?: (option: string) => string | null;
}

// A model field you can type into or pick from. A native <datalist> filters
// its list by whatever is already typed, so with a model selected it shows
// only that model; here the arrow always opens the full list, and typing
// narrows it.
export function ModelCombobox({ value, options, onChange, placeholder, emptyLabel, optionNote }: Props) {
  const [open, setOpen] = useState(false);
  // True while the list is narrowed by typing; false when opened with the arrow.
  const [filtering, setFiltering] = useState(false);
  const [active, setActive] = useState(-1);
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const query = value.trim().toLowerCase();
  const matches = filtering && query ? options.filter((o) => o.toLowerCase().includes(query)) : options;
  const items = emptyLabel && !(filtering && query) ? ["", ...matches] : matches;

  const choose = (option: string) => {
    onChange(option);
    setOpen(false);
    setFiltering(false);
    setActive(-1);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) {
        setOpen(true);
        setFiltering(false);
        setActive(0);
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActive((i) => (items.length ? (i + step + items.length) % items.length : -1));
    } else if (e.key === "Enter" && open && active >= 0 && active < items.length) {
      e.preventDefault();
      choose(items[active]);
    } else if (e.key === "Escape" && open) {
      e.stopPropagation();
      setOpen(false);
    }
  };

  return (
    <div className="combobox">
      <input
        ref={inputRef}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        value={value}
        placeholder={placeholder ?? emptyLabel}
        spellCheck={false}
        onChange={(e) => {
          onChange(e.target.value.trim());
          setOpen(true);
          setFiltering(true);
          setActive(-1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => setOpen(false)}
      />
      <button
        type="button"
        className="combobox-toggle"
        aria-label="Show all models"
        tabIndex={-1}
        // Keep focus in the input so its blur doesn't close the list first.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          setOpen((o) => !o);
          setFiltering(false);
          setActive(-1);
          inputRef.current?.focus();
        }}
      >
        ▾
      </button>
      {open && items.length > 0 && (
        <ul className="combobox-list" id={listId} role="listbox">
          {items.map((option, i) => {
            const note = option ? optionNote?.(option) : null;
            return (
              <li
                key={option || "__empty"}
                role="option"
                aria-selected={option === value}
                className={`combobox-option${i === active ? " active" : ""}${
                  option === value ? " selected" : ""
                }`}
                onMouseDown={(e) => e.preventDefault()}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(option)}
              >
                {option || <em>{emptyLabel}</em>}
                {note && <span className="combobox-note"> {note}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
