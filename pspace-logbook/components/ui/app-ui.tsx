import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import React, { Children, cloneElement, isValidElement, ReactElement, ReactNode, useState } from "react";
import { ActivityIndicator, Image, Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleProp, StyleSheet, Text, TextInput, TextInputProps, TouchableOpacity, useWindowDimensions, View, ViewStyle } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import FiveIconNav, { ActiveTab } from "@/components/layout/five-icon-nav";
import Sidebar from "@/components/layout/sidebar";
import { font, palette, surfaces, type } from "@/constants/ui";
import { useKeyboardBackHandler, useKeyboardVisible } from "@/hooks/use-keyboard-layout";
import { useAuth } from "@/context/auth-context";

export function AppScreen({ title, subtitle, tab, children, scroll = true, scrollEnabled = true, onBack, brand = false, muted = false, scrollHeader = false, contentStyle }: { title: string; subtitle?: string; tab?: ActiveTab; children: ReactNode; scroll?: boolean; scrollEnabled?: boolean; onBack?: () => void; brand?: boolean; muted?: boolean; scrollHeader?: boolean; contentStyle?: StyleProp<ViewStyle> }) {
  const router = useRouter();
  const { offline } = useAuth();
  const keyboardVisible = useKeyboardVisible();
  useKeyboardBackHandler();
  const [menuVisible, setMenuVisible] = useState(false);
  const header = <View style={[styles.header, brand && styles.brandHeader]}>
    <View style={styles.headerRow}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={tab ? "Open menu" : "Go back"} style={styles.headerButton} onPress={tab ? () => setMenuVisible(true) : onBack ?? (() => router.canGoBack() ? router.back() : router.replace("/dashboardscreen/dashboard"))}>
        <Ionicons name={tab ? "menu-outline" : "chevron-back"} size={26} color={palette.navy} />
      </TouchableOpacity>
      {brand ? <Image accessibilityLabel="PSPACE Logbook" source={require("@/assets/images/logo-with-map.png")} resizeMode="contain" style={styles.logo} /> : <Text style={[type.title, styles.title]}>{title}</Text>}
      <View style={styles.headerButton} />
    </View>
    {brand && <Text style={styles.brandTitle}>{title.toUpperCase()}</Text>}
    {subtitle && <Text style={[type.caption, styles.subtitle]}>{subtitle}</Text>}
  </View>;
  const headerInScroll = scroll && scrollHeader;
  const offlineNotice = offline && <InfoBox>Offline: your saved logbook is available. Reconnect to update your PSPACE profile.</InfoBox>;
  return (
    <View style={[styles.screen, muted && styles.muted]}>
      {!brand && <View pointerEvents="none" style={styles.mapBackdrop}><Image source={require("@/assets/images/country1.png")} resizeMode="contain" style={styles.mapAmericas} /><Image source={require("@/assets/images/country2.png")} resizeMode="contain" style={styles.mapWorld} /></View>}
      <SafeAreaView edges={tab ? ["top", "left", "right"] : ["top", "bottom", "left", "right"]} style={styles.flex}>
        <StatusBar style="dark" />
        {!headerInScroll && header}
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.viewport}>
          {scroll ? <ScrollView scrollEnabled={scrollEnabled} style={styles.viewport} contentContainerStyle={headerInScroll ? styles.scrollContent : [styles.content, muted && styles.muted, contentStyle]} keyboardShouldPersistTaps="handled" keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"} showsVerticalScrollIndicator={false}>
            {headerInScroll ? <>{header}<View style={[styles.content, muted && styles.muted, contentStyle]}>{offlineNotice}{children}</View></> : <>{offlineNotice}{children}</>}
          </ScrollView> : <View style={styles.flex}>{offlineNotice}{children}</View>}
        </KeyboardAvoidingView>
        {tab && !keyboardVisible && <FiveIconNav active={tab} />}
        <Sidebar visible={menuVisible} onClose={() => setMenuVisible(false)} />
      </SafeAreaView>
    </View>
  );
}

/** Text-only button. Buttons carry no icons; the label names the action. */
export function AppButton({ label, onPress, variant = "primary", disabled, loading, compact = false, pill = false, fill = false }: { label: string; onPress: () => void; variant?: "primary" | "secondary" | "outline"; disabled?: boolean; loading?: boolean; compact?: boolean; pill?: boolean; fill?: boolean }) {
  const foreground = variant === "secondary" ? palette.surface : palette.navy;
  return <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !!disabled || !!loading }} activeOpacity={0.8} disabled={disabled || loading} onPress={onPress} style={[styles.button, variant === "primary" ? styles.primary : variant === "secondary" ? styles.secondary : styles.outline, compact && styles.compact, pill && { borderRadius: 24 }, fill && styles.fill, (disabled || loading) && styles.disabled]}>
    {loading && <ActivityIndicator color={foreground} />}
    <Text style={[type.label, styles.buttonLabel, { color: foreground, fontSize: 14 }]}>{label}</Text>
  </TouchableOpacity>;
}

export function FormRow({ label, children }: { label: string; children: ReactNode }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width < 350 || fontScale > 1.25;
  return <View style={[styles.formRow, stacked && styles.stacked]}><Text style={[type.label, !stacked && styles.rowLabel]}>{label}</Text><View style={[styles.inputGroup, !stacked && styles.flex]}>{children}</View></View>;
}

export function FormField({ label, error, layout = "stacked", ...props }: TextInputProps & { label: string; error?: string; layout?: "stacked" | "row" }) {
  // Fields have no outline at rest; a navy ring shows which one has the keyboard.
  const [focused, setFocused] = useState(false);
  const input = <View style={styles.inputGroup}><TextInput accessibilityLabel={label} placeholderTextColor={palette.muted} numberOfLines={props.multiline ? undefined : 1} {...props}
    onFocus={(event) => { setFocused(true); props.onFocus?.(event); }} onBlur={(event) => { setFocused(false); props.onBlur?.(event); }}
    style={[styles.input, props.multiline && styles.multiline, focused && styles.focused, !!error && styles.invalid, props.style]} />{error && <Text style={styles.error}>{error}</Text>}</View>;
  return layout === "row" ? <FormRow label={label}>{input}</FormRow> : <View style={styles.field}><Text style={type.label}>{label}</Text>{input}</View>;
}

export function SelectField({ label, value, onPress, disabled, layout = "stacked" }: { label: string; value: string; onPress: () => void; disabled?: boolean; layout?: "stacked" | "row" }) {
  const select = <TouchableOpacity accessibilityRole="button" accessibilityLabel={label + ": " + value} style={[styles.input, styles.select, disabled && styles.disabled]} onPress={() => { Keyboard.dismiss(); onPress(); }} disabled={disabled}><Text style={[type.body, styles.flex, styles.inputGroup]}>{value}</Text><Ionicons name="chevron-down" color={palette.navy} size={18} /></TouchableOpacity>;
  return layout === "row" ? <FormRow label={label}>{select}</FormRow> : <View style={styles.field}><Text style={type.label}>{label}</Text>{select}</View>;
}

export function SectionHeading({ title, icon = "airplane-outline" }: { title: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return <View style={styles.sectionHeading}><View style={styles.sectionIcon}><Ionicons name={icon} size={27} color={palette.navy} /></View><Text style={[type.heading, styles.sectionTitle]}>{title}</Text></View>;
}
/** Buttons side by side at equal width. Put Cancel first and the main action last. */
export function ActionRow({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  // Buttons fill their cell so a label that wraps to two lines never leaves its neighbour shorter.
  return <View style={[styles.actionRow, style]}>{Children.toArray(children).map((child, index) => <View key={index} style={styles.flex}>{isValidElement(child) && child.type === AppButton ? cloneElement(child as ReactElement<{ fill?: boolean }>, { fill: true }) : child}</View>)}</View>;
}
export function InfoBox({ children }: { children: ReactNode }) {
  return <View style={styles.info}><Ionicons name="information-circle-outline" size={20} color={palette.navy} /><Text style={[type.caption, styles.flex, { color: palette.navy }]}>{children}</Text></View>;
}
export function EmptyState({ title, message, icon = "reader-outline" }: { title: string; message: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return <View style={[surfaces.card, styles.empty]}><Ionicons name={icon} size={32} color={palette.navy} /><Text style={type.heading}>{title}</Text><Text style={[type.body, styles.emptyText]}>{message}</Text></View>;
}
export const appStyles = StyleSheet.create({ row: { flexDirection: "row", gap: 12 }, flex: { flex: 1 }, section: { gap: 16 }, card: surfaces.card, error: { ...type.caption, color: palette.danger }, centeredAction: { alignSelf: "center", minWidth: 160, width: "65%", maxWidth: 300 } });

const styles = StyleSheet.create({
  // Every screen uses the soft grey so white cards read as cards without outlines.
  screen: { flex: 1, backgroundColor: palette.background }, muted: { backgroundColor: palette.background }, flex: { flex: 1 },
  viewport: { flex: 1, minHeight: 0, overflow: "hidden" }, scrollContent: { flexGrow: 1 },
  mapBackdrop: { position: "absolute", left: 0, right: 0, top: 0, height: 190, overflow: "hidden" },
  mapAmericas: { position: "absolute", width: 155, height: 220, top: -90, left: -65, tintColor: palette.navy, opacity: 0.08 },
  mapWorld: { position: "absolute", width: 245, height: 170, top: -90, right: -100, tintColor: palette.navy, opacity: 0.045 },
  header: { paddingHorizontal: 10, paddingVertical: 8, minHeight: 76, justifyContent: "center" },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, title: { flex: 1, textAlign: "center" },
  headerButton: { width: 44, height: 44, alignItems: "center", justifyContent: "center" }, subtitle: { textAlign: "center", paddingHorizontal: 16, marginTop: 4 },
  brandHeader: { paddingTop: 0, paddingBottom: 8 }, logo: { width: 65, height: 53 }, brandTitle: { ...type.title, fontFamily: font.medium, fontSize: 28, textAlign: "center", marginTop: 2, letterSpacing: 0.2 },
  content: { flexGrow: 1, gap: 16, padding: 18, paddingTop: 14, paddingBottom: 32 },
  button: { minHeight: 48, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 9, borderWidth: 1 },
  buttonLabel: { flexShrink: 1, textAlign: "center" },
  compact: { alignSelf: "center", minWidth: 150, maxWidth: "100%" },
  primary: { backgroundColor: palette.amber, borderColor: palette.amber }, secondary: { backgroundColor: palette.navy, borderColor: palette.navy, borderRadius: 24 }, // "outline" keeps its name for callers but is now a tonal button: navy text on a light navy fill, no border.
  outline: { borderColor: palette.tint, backgroundColor: palette.tint },
  disabled: { opacity: 0.45 }, field: { gap: 7 }, actionRow: { flexDirection: "row", gap: 12 }, fill: { flexGrow: 1 },
  inputGroup: { minWidth: 0 },
  input: { ...type.body, fontSize: 14, backgroundColor: palette.field, minHeight: 48, borderWidth: 1.5, borderColor: "transparent", borderRadius: 12, paddingHorizontal: 13, paddingVertical: 10 },
  focused: { borderColor: palette.navy, backgroundColor: palette.surface }, invalid: { borderColor: palette.danger },
  multiline: { minHeight: 110, textAlignVertical: "top" }, error: { ...type.caption, color: palette.danger, marginTop: 5 },
  select: { flexDirection: "row", alignItems: "center", gap: 7 }, formRow: { flexDirection: "row", alignItems: "center", gap: 12 }, rowLabel: { width: 100, fontSize: 12, lineHeight: 18 }, stacked: { flexDirection: "column", gap: 7, alignItems: "stretch" },
  info: { backgroundColor: palette.info, borderRadius: 5, padding: 15, flexDirection: "row", gap: 12, alignItems: "flex-start" },
  empty: { alignItems: "center", paddingVertical: 30, gap: 14 }, emptyText: { color: palette.muted, textAlign: "center" },
  sectionHeading: { flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 3 }, sectionIcon: { borderBottomWidth: 1.5, borderBottomColor: palette.navy, paddingBottom: 3 },
  sectionTitle: { flexShrink: 1 },
});
