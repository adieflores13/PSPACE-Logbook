import React, { useMemo, useRef, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Svg, { Path } from "react-native-svg";
import { palette, type } from "@/constants/ui";
import { hasSignature, signaturePoint, SIGNATURE_HEIGHT, SIGNATURE_VIEWBOX, SIGNATURE_WIDTH, undoStroke } from "@/utils/signature";

export function SignatureView({ path, height = 70 }: { path: string; height?: number }) {
  if (!hasSignature(path)) return null;
  return <Svg width={(height * SIGNATURE_WIDTH) / SIGNATURE_HEIGHT} height={height} viewBox={SIGNATURE_VIEWBOX}>
    <Path d={path} stroke={palette.navy} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
  </Svg>;
}

type PadProps = {
  label: string;
  value: string;
  onChange: (path: string) => void;
  onDrawingChange: (active: boolean) => void;
  disabled?: boolean;
};

export function SignaturePad({ label, value, onChange, onDrawingChange, disabled }: PadProps) {
  // Only the active stroke rerenders the pad. A cancelled touch never changes saved ink.
  const [preview, setPreview] = useState("");
  const stroke = useRef("");
  const size = useRef({ width: 0, height: 0 });
  const props = useRef({ value, disabled, onChange, onDrawingChange });
  props.current = { value, disabled, onChange, onDrawingChange };
  const gesture = useMemo(() => {
    const point = ({ x, y }: { x: number; y: number }) => signaturePoint(x, y, size.current.width, size.current.height);
    // Claim touches natively before the surrounding ScrollView can steal a fast stroke.
    return Gesture.Pan().enabled(!disabled).minDistance(0).maxPointers(1).runOnJS(true)
      .onBegin((event) => {
        if (!size.current.width || !size.current.height) return;
        props.current.onDrawingChange(true);
        stroke.current = `M${point(event)}`;
        setPreview(stroke.current);
      })
      .onUpdate((event) => {
        if (!stroke.current || event.numberOfPointers !== 1) return;
        stroke.current += ` L${point(event)}`;
        setPreview(stroke.current);
      })
      .onFinalize((event, success) => {
        const { value, disabled, onChange, onDrawingChange } = props.current;
        if (success && !disabled && stroke.current) {
          const path = `${stroke.current} L${point(event)}`;
          if (hasSignature(path)) onChange([value, path].filter(Boolean).join(" "));
        }
        stroke.current = "";
        setPreview("");
        onDrawingChange(false);
      });
  }, [disabled]);
  const drawing = [value, preview].filter(Boolean).join(" ");
  const locked = disabled || !value || !!preview;
  return <View style={styles.wrapper}>
    <View style={styles.labelRow}>
      <Text style={[type.label, styles.label]}>{label}</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Undo last stroke" disabled={locked} onPress={() => onChange(undoStroke(value))} style={styles.clear}><Text style={[type.label, locked && styles.muted]}>Undo</Text></TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`Clear ${label}`} disabled={locked} onPress={() => onChange("")} style={styles.clear}><Text style={[type.label, locked && styles.muted]}>Clear</Text></TouchableOpacity>
    </View>
    <GestureDetector gesture={gesture}>
      <View accessible accessibilityLabel={`${label}. Draw the signature with one finger.`} style={[styles.pad, !!preview && styles.active, disabled && styles.disabled]} onLayout={({ nativeEvent }) => { size.current = nativeEvent.layout; }}>
        <Svg pointerEvents="none" width="100%" height="100%" viewBox={SIGNATURE_VIEWBOX}>
          {!!drawing && <Path d={drawing} stroke={palette.navy} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />}
        </Svg>
        {!drawing && <Text pointerEvents="none" style={styles.hint}>Sign here</Text>}
        <View pointerEvents="none" style={styles.baseline} />
      </View>
    </GestureDetector>
  </View>;
}
const styles = StyleSheet.create({
  wrapper: { alignSelf: "stretch" }, labelRow: { flexDirection: "row", alignItems: "center", gap: 8 }, label: { flex: 1 }, clear: { minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center" },
  active: { borderColor: palette.navy },
  // Filled like the other fields; the ring appears only while drawing (see active).
  pad: { width: "100%", aspectRatio: SIGNATURE_WIDTH / SIGNATURE_HEIGHT, borderWidth: 1.5, borderColor: "transparent", borderRadius: 12, backgroundColor: palette.field, overflow: "hidden" },
  hint: { ...type.caption, position: "absolute", left: 12, top: 10 }, baseline: { position: "absolute", left: 16, right: 16, bottom: "28%", borderBottomWidth: 1, borderBottomColor: palette.muted, borderStyle: "dashed" },
  muted: { color: palette.muted }, disabled: { opacity: 0.45 },
});
