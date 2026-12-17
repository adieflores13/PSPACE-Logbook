import { StatusBar } from "expo-status-bar";
import React, { ComponentProps, useEffect, useState } from "react";
import { Keyboard, Modal, Platform } from "react-native";

type AppModalProps = ComponentProps<typeof Modal> & { statusBarStyle?: "light" | "dark" };

export function AppModal({ children, onRequestClose, onShow, visible = true, statusBarStyle, ...props }: AppModalProps) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!visible) { setReady(false); return; }
    // Android copies the activity's bar appearance when creating the dialog window.
    const frame = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(frame);
  }, [visible]);
  return <>
    {visible && <StatusBar style={statusBarStyle ?? (props.transparent ? "light" : "dark")} />}
    <Modal {...props} visible={visible && (Platform.OS !== "android" || ready)} statusBarTranslucent navigationBarTranslucent
    onShow={(event) => { Keyboard.dismiss(); onShow?.(event); }}
    onRequestClose={(event) => {
      if (Keyboard.isVisible()) Keyboard.dismiss();
      else onRequestClose?.(event);
    }}>
    {children}
    </Modal>
  </>;
}
