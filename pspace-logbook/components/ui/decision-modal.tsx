import { Ionicons } from "@expo/vector-icons";
import React, { ReactNode } from "react";
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppModal as Modal } from "@/components/ui/app-modal";
import { ActionRow, AppButton } from "@/components/ui/app-ui";
import { palette, type } from "@/constants/ui";
import { isCompactWidth } from "@/utils/responsive-layout";

type Props = {
  visible: boolean; title: string; description?: string; children?: ReactNode;
  icon?: keyof typeof Ionicons.glyphMap; illustration?: ReactNode; tone?: "neutral" | "success" | "warning";
  primaryLabel: string; onPrimary: () => void; secondaryLabel?: string; onSecondary?: () => void;
  loading?: boolean; error?: string | null; onDismiss?: () => void;
};
export function DecisionModal({ visible, title, description, children, icon = "airplane-outline", illustration, tone = "neutral", primaryLabel, onPrimary, secondaryLabel, onSecondary, loading, error, onDismiss }: Props) {
  const insets = useSafeAreaInsets();
  const { height, width, fontScale } = useWindowDimensions();
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!loading) (onDismiss ?? onSecondary)?.(); }}>
    <View style={[styles.overlay, { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 }]}><View accessibilityViewIsModal style={[styles.modal, { maxHeight: height - insets.top - insets.bottom - 32 }]}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={[styles.circle, isCompactWidth(width, fontScale) && styles.compactCircle, tone === "warning" && styles.warning, tone === "success" && styles.success]}>
          {illustration ?? <Ionicons name={icon} size={52} color={tone === "success" ? palette.success : palette.navy} />}
          <Text style={styles.title}>{title}</Text>
          {children}
          {description && <Text style={styles.description}>{description}</Text>}
        </View>
        {error && <Text style={styles.error} accessibilityRole="alert">{error}</Text>}
      </ScrollView>
      <ActionRow style={styles.actions}>{secondaryLabel && <AppButton pill variant="outline" label={secondaryLabel} onPress={() => onSecondary?.()} disabled={loading} />}<AppButton pill variant="secondary" label={primaryLabel} onPress={onPrimary} loading={loading} /></ActionRow>
    </View></View>
  </Modal>;
}
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "rgba(3,36,65,0.78)", padding: 24 },
  modal: { width: "100%", maxWidth: 360, maxHeight: "90%", backgroundColor: palette.surface, borderRadius: 22, overflow: "hidden" },
  scroll: { flexGrow: 0, flexShrink: 1 }, content: { paddingHorizontal: 20, paddingVertical: 24, alignItems: "center", gap: 24 },
  circle: { backgroundColor: palette.soft, width: "100%", maxWidth: 280, minHeight: 260, borderRadius: 160, alignItems: "center", justifyContent: "center", padding: 22, gap: 10 },
  warning: { backgroundColor: "#FFF0D7" }, success: { backgroundColor: palette.soft },
  compactCircle: { minHeight: 200, padding: 16 },
  title: { ...type.heading, fontSize: 18, lineHeight: 24, textAlign: "center" }, description: { ...type.caption, textAlign: "center" }, actions: { alignSelf: "stretch", flexShrink: 0, paddingHorizontal: 20, paddingBottom: 24 }, error: { ...type.body, color: palette.danger },
});
