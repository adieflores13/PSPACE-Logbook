import React, { useMemo, useRef, useState } from "react";
import { GestureResponderEvent, PanResponder, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { palette, type } from "@/constants/ui";

/** Signatures are stored as SVG path data in this fixed coordinate space, so they render the same at any size. */
export const SIGNATURE_WIDTH = 320;
export const SIGNATURE_HEIGHT = 140;
const viewBox = `0 0 ${SIGNATURE_WIDTH} ${SIGNATURE_HEIGHT}`;

export function SignatureView({ path, height = 70 }: { path: string; height?: number }) {
  return <Svg width={(height * SIGNATURE_WIDTH) / SIGNATURE_HEIGHT} height={height} viewBox={viewBox}>
    <Path d={path} stroke={palette.navy} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

/** Draw-to-sign box. It owns its strokes and reports them through onChange; give it a new `key` to reset it. */
export function SignaturePad({ label, onChange, disabled }: { label: string; onChange: (path: string) => void; disabled?: boolean }) {
  const [drawing, setDrawing] = useState("");
  const path = useRef("");
  const width = useRef(0);
  const props = useRef({ disabled, onChange });
  props.current = { disabled, onChange };
  const responder = useMemo(() => {
    const point = (event: GestureResponderEvent) => {
      const scale = width.current ? SIGNATURE_WIDTH / width.current : 1;
      const x = Math.min(SIGNATURE_WIDTH, Math.max(0, event.nativeEvent.locationX * scale));
      const y = Math.min(SIGNATURE_HEIGHT, Math.max(0, event.nativeEvent.locationY * scale));
      return `${Math.round(x)} ${Math.round(y)}`;
    };
    const finish = () => props.current.onChange(path.current);
    return PanResponder.create({
      onStartShouldSetPanResponder: () => !props.current.disabled,
      onMoveShouldSetPanResponder: () => !props.current.disabled,
      // Keep the stroke when a parent ScrollView tries to take over the gesture.
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (event) => { path.current = `${path.current} M${point(event)}`.trim(); setDrawing(path.current); },
      onPanResponderMove: (event) => { path.current += ` L${point(event)}`; setDrawing(path.current); },
      onPanResponderRelease: finish,
      onPanResponderTerminate: finish,
    });
  }, []);
  const clear = () => { path.current = ""; setDrawing(""); onChange(""); };
  return <View style={styles.wrapper}>
    <View style={styles.labelRow}><Text style={type.label}>{label}</Text><TouchableOpacity accessibilityRole="button" accessibilityLabel={`Clear ${label}`} disabled={disabled || !drawing} onPress={clear} style={styles.clear}><Text style={[type.label, (!drawing || disabled) && styles.muted]}>Clear</Text></TouchableOpacity></View>
    <View accessible accessibilityLabel={`${label}. Draw the signature with one finger.`} style={[styles.pad, disabled && styles.disabled]} onLayout={(event) => { width.current = event.nativeEvent.layout.width; }} {...responder.panHandlers}>
      <Svg pointerEvents="none" width="100%" height="100%" viewBox={viewBox}>
        <Path d={drawing} stroke={palette.navy} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </Svg>
      {!drawing && <Text pointerEvents="none" style={styles.hint}>Sign here</Text>}
      <View pointerEvents="none" style={styles.baseline} />
    </View>
  </View>;
}
const styles = StyleSheet.create({
  wrapper: { gap: 7, alignSelf: "stretch" }, labelRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, clear: { minHeight: 44, minWidth: 44, alignItems: "flex-end", justifyContent: "center" },
  pad: { width: "100%", aspectRatio: SIGNATURE_WIDTH / SIGNATURE_HEIGHT, borderWidth: 1, borderColor: palette.border, borderRadius: 5, backgroundColor: palette.surface, overflow: "hidden" },
  hint: { ...type.caption, position: "absolute", left: 12, top: 10 }, baseline: { position: "absolute", left: 16, right: 16, bottom: "28%", borderBottomWidth: 1, borderBottomColor: palette.border, borderStyle: "dashed" },
  muted: { color: palette.muted }, disabled: { opacity: 0.45 },
});
