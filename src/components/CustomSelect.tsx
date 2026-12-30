import { type CSSProperties, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

export type SelectOption = {
  value: string;
  label: string;
  description?: string;
  icon?: ReactNode;
};

type CustomSelectProps = {
  options: SelectOption[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  name?: string;
  id?: string;
  ariaLabel?: string;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  compact?: boolean;
};

type MenuPosition = {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
  openUpward: boolean;
};

export function CustomSelect({
  options,
  value: controlledValue,
  defaultValue,
  onChange,
  name,
  id,
  ariaLabel,
  placeholder = "Select an option",
  disabled = false,
  className = "",
  compact = false,
}: CustomSelectProps) {
  const isControlled = controlledValue !== undefined;
  const [internalValue, setInternalValue] = useState(defaultValue ?? options[0]?.value ?? "");
  const currentValue = isControlled ? controlledValue : internalValue;
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [menuPos, setMenuPos] = useState<MenuPosition | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (!isControlled && !options.some((opt) => opt.value === internalValue) && options[0]) {
      setInternalValue(options[0].value);
    }
  }, [options, internalValue, isControlled]);

  const selectedIndex = options.findIndex((opt) => opt.value === currentValue);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const close = useCallback((returnFocus = false) => {
    setOpen(false);
    if (returnFocus) triggerRef.current?.focus();
  }, []);

  const selectOption = useCallback((opt: SelectOption) => {
    if (!isControlled) setInternalValue(opt.value);
    onChange?.(opt.value);
    close(true);
  }, [isControlled, onChange, close]);

  const openMenu = () => {
    if (disabled || !options.length) return;
    setActiveIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  };

  const updateMenuPosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const gap = 6;
    const viewportMargin = 10;
    const desiredHeight = Math.min(options.length * 42 + 12, 240);
    const spaceBelow = window.innerHeight - rect.bottom - gap - viewportMargin;
    const spaceAbove = rect.top - gap - viewportMargin;
    const shouldFlipUp = spaceBelow < Math.min(desiredHeight, 180) && spaceAbove > spaceBelow;
    const maxHeight = Math.max(120, Math.min(240, shouldFlipUp ? spaceAbove : spaceBelow));
    const width = Math.min(Math.max(rect.width, 160), window.innerWidth - viewportMargin * 2);
    const left = Math.min(Math.max(viewportMargin, rect.left), window.innerWidth - viewportMargin - width);

    setMenuPos({
      ...(shouldFlipUp
        ? { bottom: window.innerHeight - rect.top + gap }
        : { top: rect.bottom + gap }),
      left,
      width,
      maxHeight,
      openUpward: shouldFlipUp,
    });
  }, [options.length]);

  useLayoutEffect(() => {
    if (!open) {
      setMenuPos(null);
      return;
    }
    updateMenuPosition();
  }, [open, updateMenuPosition]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    };

    const handleScrollOrResize = (event: Event) => {
      if (event.type === "scroll" && listRef.current?.contains(event.target as Node)) return;
      updateMenuPosition();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        close(true);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setActiveIndex((prev) => (prev + 1) % options.length);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
      } else if (event.key === "Home") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setActiveIndex(0);
      } else if (event.key === "End") {
        event.preventDefault();
        event.stopImmediatePropagation();
        setActiveIndex(options.length - 1);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        event.stopImmediatePropagation();
        const opt = options[activeIndex];
        if (opt) selectOption(opt);
      } else if (event.key === "Tab") {
        setOpen(false);
      }
    };

    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("resize", handleScrollOrResize);
    window.addEventListener("scroll", handleScrollOrResize, true);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("resize", handleScrollOrResize);
      window.removeEventListener("scroll", handleScrollOrResize, true);
    };
  }, [open, activeIndex, options, close, selectOption, updateMenuPosition]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const item = listRef.current.children[activeIndex] as HTMLElement | undefined;
    item?.scrollIntoView({ block: "nearest" });
  }, [open, activeIndex]);

  const menuStyle: CSSProperties | undefined = menuPos
    ? {
        position: "fixed",
        zIndex: 60,
        top: menuPos.top,
        bottom: menuPos.bottom,
        left: menuPos.left,
        right: "auto",
        width: menuPos.width,
        maxHeight: menuPos.maxHeight,
      }
    : undefined;

  const menu = open && menuPos && typeof document !== "undefined"
    ? createPortal(
        <div
          ref={listRef}
          id={listboxId}
          role="listbox"
          style={menuStyle}
          className={`custom-select-menu custom-select-portal ${menuPos.openUpward ? "open-upward" : ""}`}
        >
          {options.map((option, index) => {
            const isSelected = option.value === currentValue;
            const isActive = index === activeIndex;
            return (
              <button
                key={option.value}
                id={`${listboxId}-opt-${index}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                className={`custom-select-option ${isSelected ? "is-selected" : ""} ${isActive ? "is-active" : ""}`}
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => selectOption(option)}
              >
                {option.icon && <span className="custom-select-option-icon">{option.icon}</span>}
                <span className="custom-select-option-copy">
                  <strong>{option.label}</strong>
                  {option.description && <small>{option.description}</small>}
                </span>
                {isSelected && <Check size={14} className="custom-select-check" aria-hidden="true" />}
              </button>
            );
          })}
        </div>,
        document.body,
      )
    : null;

  return (
    <div ref={rootRef} className={`custom-select ${open ? "is-open" : ""} ${compact ? "is-compact" : ""} ${className}`}>
      {name && <input type="hidden" name={name} value={currentValue} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        className="custom-select-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && options[activeIndex] ? `${listboxId}-opt-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        onClick={() => (open ? close(false) : openMenu())}
        onKeyDown={(event) => {
          if (!open && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
            event.preventDefault();
            openMenu();
          }
        }}
      >
        <span className="custom-select-value">
          {selectedOption?.icon && <span className="custom-select-icon">{selectedOption.icon}</span>}
          <span className={`custom-select-label ${selectedOption ? "" : "is-placeholder"}`}>
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>
        <ChevronDown size={15} className="custom-select-chevron" aria-hidden="true" />
      </button>
      {menu}
    </div>
  );
}
