import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Keyboard,
  ScrollView,
  TextInput,
  type ScrollViewProps,
} from "react-native";

// Measure in window coordinates: nested setup headers and modal sheets do not
// share the keyboard's origin. Re-check after IME and viewport layout settle.
export function FocusScrollView({
  topInset = 0,
  ...props
}: ScrollViewProps & { topInset?: number }) {
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const frame = useRef<number | null>(null);
  const [typing, setTyping] = useState(Keyboard.isVisible());
  const ensureVisible = useCallback(() => {
    const input = TextInput.State.currentlyFocusedInput();
    const viewport = scroll.current;
    if (!input || !viewport || !Keyboard.isVisible()) return;
    viewport.measureInWindow((_x, top, _w, height) => {
      input.measureInWindow((_ix, y, _iw, inputHeight) => {
        const bottom =
          Math.min(top + height, Keyboard.metrics()?.screenY ?? Infinity) - 16;
        const delta =
          y + inputHeight > bottom
            ? y + inputHeight - bottom
            : y < top + topInset + 12
              ? y - top - topInset - 12
              : 0;
        if (Math.abs(delta) > 2)
          viewport.scrollTo({
            y: Math.max(0, offset.current + delta),
            animated: true,
          });
      });
    });
  }, [topInset]);
  const schedule = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = requestAnimationFrame(ensureVisible);
    });
  }, [ensureVisible]);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      setTyping(true);
      schedule();
    });
    // Return to the top so the page header is never left clipped after typing.
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      setTyping(false);
      scroll.current?.scrollTo({ y: 0, animated: true });
    });
    return () => {
      show.remove();
      hide.remove();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [schedule]);
  return (
    <ScrollView
      showsVerticalScrollIndicator={false}
      {...props}
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      scrollEventThrottle={16}
      contentContainerStyle={[
        props.contentContainerStyle,
        typing && {
          justifyContent: "flex-start",
          paddingTop: topInset + 12,
          // Room to scroll the focused field above the keyboard, even on short pages.
          paddingBottom: (Keyboard.metrics()?.height ?? 320) + 24,
        },
      ]}
      onFocus={schedule}
      onLayout={(event) => {
        props.onLayout?.(event);
        schedule();
      }}
      onContentSizeChange={(w, h) => {
        props.onContentSizeChange?.(w, h);
        schedule();
      }}
      onScroll={(event) => {
        offset.current = event.nativeEvent.contentOffset.y;
        props.onScroll?.(event);
      }}
    />
  );
}
