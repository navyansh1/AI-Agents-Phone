import React, {
  cloneElement,
  useEffect,
  useRef,
  useState,
  type ReactElement,
} from "react";

// Modal timings and classes follow the Transitions.dev modal recipe.
export function MotionOverlay({
  open,
  onClose,
  children,
}: {
  open: boolean;
  onClose: () => void;
  children: ReactElement<{ className?: string }>;
}) {
  const [present, setPresent] = useState(open),
    [phase, setPhase] = useState("");
  const root = useRef<HTMLDivElement>(null),
    close = useRef(onClose),
    content = useRef(children);
  close.current = onClose;
  if (open) content.current = children;
  useEffect(() => {
    let first = 0,
      second = 0,
      timer = 0;
    if (open) {
      setPresent(true);
      setPhase("");
      first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setPhase("is-open"));
      });
    } else {
      setPhase("is-closing");
      const duration = window.matchMedia("(prefers-reduced-motion: reduce)")
        .matches
        ? 0
        : parseFloat(
            getComputedStyle(document.documentElement).getPropertyValue(
              "--modal-close-dur",
            ),
          ) || 150;
      timer = window.setTimeout(() => {
        setPresent(false);
        setPhase("");
      }, duration);
    }
    return () => {
      cancelAnimationFrame(first);
      cancelAnimationFrame(second);
      clearTimeout(timer);
    };
  }, [open]);
  useEffect(() => {
    if (!present) return;
    const previous = document.activeElement as HTMLElement | null,
      overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const elements = () =>
      Array.from(
        root.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]',
        ) || [],
      ).filter((element) => element.getClientRects().length);
    const frame = requestAnimationFrame(() => elements()[0]?.focus());
    const handle = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        close.current();
      }
      if (event.key !== "Tab") return;
      const choices = elements(),
        first = choices[0],
        last = choices[choices.length - 1];
      if (!first) {
        event.preventDefault();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", handle);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", handle);
      previous?.focus();
    };
  }, [present]);
  if (!present) return null;
  return (
    <div className="overlay" ref={root} onClick={() => close.current()}>
      {cloneElement(content.current, {
        className: `${content.current.props.className || ""} t-modal ${phase}`,
      })}
    </div>
  );
}
