import { useId, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Shows `text` in a button-styled box right away on hover or keyboard focus (a native
 * title tooltip waits about a second). On hover its top-left corner follows the
 * pointer; on focus it sits under the content. The box is put on the page body, so a
 * scrolling container can't clip it.
 */
export function HoverTip({
  text,
  className,
  children,
}: {
  text: string;
  className?: string;
  children: ReactNode;
}) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const id = useId();

  function showUnder(el: HTMLElement) {
    const rect = el.getBoundingClientRect();
    setAt({ x: rect.left, y: rect.bottom });
  }

  return (
    <span
      className={className}
      tabIndex={0}
      aria-describedby={at ? id : undefined}
      onPointerEnter={(e) => setAt({ x: e.clientX, y: e.clientY })}
      onPointerMove={(e) => setAt({ x: e.clientX, y: e.clientY })}
      onPointerLeave={() => setAt(null)}
      onFocus={(e) => showUnder(e.currentTarget)}
      onBlur={() => setAt(null)}>
      {children}
      {at && <FloatingTip id={id} text={text} at={at} />}
    </span>
  );
}

/** The button-styled tip box with its top-left corner at `at` (page coordinates), put on the page body. */
export function FloatingTip({ id, text, at }: { id?: string; text: string; at: { x: number; y: number } }) {
  return createPortal(
    <span id={id} role="tooltip" className="tt-tip" style={{ left: at.x, top: at.y }}>
      {text}
    </span>,
    document.body,
  );
}
