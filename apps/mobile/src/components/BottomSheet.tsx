// Adapted from the owner's Refero ErrorSheet/EditItemSheet: rounded, reachable
// sheet, dim backdrop, fixed action and a small entrance (no full-screen slide).
import React, { useEffect, useState } from "react";
import {
  Animated,
  KeyboardAvoidingView,
  Keyboard,
  Modal,
  Pressable,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, colors, ui } from "../ui";
import { useReducedMotion } from "../useReducedMotion";
import { HazeBackground } from "./HazeBackground";
import { FocusScrollView } from "./FocusScrollView";

export function BottomSheet({
  visible,
  title,
  children,
  onClose,
  closeLabel = "Done",
  action,
}: {
  visible: boolean;
  title: string;
  children: React.ReactNode;
  onClose: () => void;
  closeLabel?: string;
  /** Main action; the close button then becomes the quiet one below it. */
  action?: { label: string; onPress: () => void };
}) {
  const [entry] = useState(() => new Animated.Value(0));
  const reduced = useReducedMotion();
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };
  useEffect(() => {
    if (!visible) return;
    entry.setValue(reduced ? 1 : 0);
    const animation = Animated.timing(entry, {
      toValue: 1,
      duration: reduced ? 0 : 320,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [visible, reduced, entry]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduced ? "none" : "fade"}
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        behavior="padding"
        style={{
          flex: 1,
          justifyContent: "flex-end",
          backgroundColor: "#120c14a6",
        }}
      >
        <Pressable
          style={{ position: "absolute", inset: 0 }}
          accessibilityRole="button"
          accessibilityLabel="Close sheet"
          onPress={close}
        />
        <Animated.View
          accessibilityViewIsModal
          style={{
            width: "94%",
            maxWidth: 440,
            maxHeight: "82%",
            alignSelf: "center",
            marginBottom: 8,
            borderRadius: 26,
            borderWidth: 0.75,
            borderColor: "#bdaab9",
            backgroundColor: "#2c2330",
            overflow: "hidden",
            opacity: entry,
            transform: [
              {
                translateY: entry.interpolate({
                  inputRange: [0, 1],
                  outputRange: [24, 0],
                }),
              },
            ],
          }}
        >
          <HazeBackground />
          <SafeAreaView
            edges={["bottom"]}
            style={{
              paddingHorizontal: 22,
              paddingTop: 16,
              gap: 18,
              flexShrink: 1,
            }}
          >
            <View
              style={{
                width: 36,
                height: 4,
                borderRadius: 2,
                alignSelf: "center",
                backgroundColor: "#bdaab9",
              }}
            />
            <Text accessibilityRole="header" style={ui.heading}>
              {title}
            </Text>
            <FocusScrollView
            showsVerticalScrollIndicator
            persistentScrollbar
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{ gap: 16, paddingBottom: 4 }}
              style={{ flexGrow: 0 }}
            >
              {children}
            </FocusScrollView>
            <View style={{ paddingBottom: 16, gap: 10 }}>
              {action && <Button label={action.label} primary onPress={action.onPress} />}
              <Button label={closeLabel} primary={!action} onPress={close} />
            </View>
          </SafeAreaView>
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function FeedbackSheet({
  message,
  onClose,
}: {
  message: string;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      visible={Boolean(message)}
      title="Check this"
      closeLabel="OK"
      onClose={onClose}
    >
      <Text selectable style={[ui.body, { color: colors.text }]}>
        {message}
      </Text>
    </BottomSheet>
  );
}

/** Our own yes/no sheet, in place of Android's grey Alert dialog. */
export function ConfirmSheet({
  visible,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <BottomSheet
      visible={visible}
      title={title}
      closeLabel="Cancel"
      action={{
        label: confirmLabel,
        onPress: () => {
          onClose();
          onConfirm();
        },
      }}
      onClose={onClose}
    >
      <Text style={[ui.body, { color: colors.text, textAlign: "center" }]}>{message}</Text>
    </BottomSheet>
  );
}
