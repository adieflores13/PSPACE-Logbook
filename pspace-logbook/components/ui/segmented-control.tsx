import { Ionicons } from "@expo/vector-icons";
import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { palette, type } from "@/constants/ui";

export type SegmentOption<T extends string> = { value: T; label: string; icon?: keyof typeof Ionicons.glyphMap };
/** A row of mutually exclusive choices that wraps on narrow screens. */
export function SegmentedControl<T extends string>({ label, options, value, onChange, disabled }: { label: string; options: readonly SegmentOption<T>[]; value: T; onChange: (value: T) => void; disabled?: boolean }) {
  return <View style={styles.wrapper} accessibilityRole="radiogroup" accessibilityLabel={label}>
    <Text style={type.label}>{label}</Text>
    <View style={styles.row}>{options.map((option) => {
      const selected = option.value === value;
      return <TouchableOpacity key={option.value} disabled={disabled} accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }} onPress={() => onChange(option.value)} style={[styles.option, selected && styles.selected, disabled && styles.disabled]}>
        {option.icon && <Ionicons name={option.icon} size={16} color={selected ? palette.surface : palette.navy} />}
        <Text style={[styles.text, selected && styles.selectedText]}>{option.label}</Text>
      </TouchableOpacity>;
    })}</View>
  </View>;
}
const styles = StyleSheet.create({
  wrapper: { gap: 7 }, row: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  option: { flexGrow: 1, minWidth: 72, minHeight: 44, borderWidth: 1, borderColor: palette.border, borderRadius: 5, paddingHorizontal: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  selected: { backgroundColor: palette.navy, borderColor: palette.navy }, disabled: { opacity: 0.45 },
  text: { ...type.label, fontSize: 12, textAlign: "center" }, selectedText: { color: palette.surface },
});
