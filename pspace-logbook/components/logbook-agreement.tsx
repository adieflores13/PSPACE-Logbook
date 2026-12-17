import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import React, { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";
import { ActivityIndicator, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { ActionRow, AppButton } from "@/components/ui/app-ui";
import { palette, surfaces, type } from "@/constants/ui";
import { useAuth } from "@/context/auth-context";
import { loadSetting, saveSetting } from "@/services/local-records";
import { type Acceptance, AGREEMENT_SECTIONS, AGREEMENT_VERSION, allChecked, type Clause, isCurrentAgreement } from "@/utils/agreement";

const Receipt = createContext<Acceptance | null>(null);

function Clauses({ selected = [], toggle, disabled }: { selected?: Clause[]; toggle?: (id: Clause) => void; disabled?: boolean }) {
  return <>{AGREEMENT_SECTIONS.map(({ id, title, body, check }) => {
    const checked = selected.includes(id);
    return <View key={id} style={[surfaces.card, styles.section, checked && styles.checked]}>
      <Text style={type.heading}>{title}</Text>
      <Text style={type.body}>{body}</Text>
      {toggle && <TouchableOpacity accessibilityRole="checkbox" accessibilityState={{ checked, disabled }} disabled={disabled}
        onPress={() => toggle(id)} style={styles.check}>
        <Ionicons name={checked ? "checkbox" : "square-outline"} size={25} color={palette.navy} />
        <Text style={[type.label, styles.flex]}>{check}</Text>
      </TouchableOpacity>}
    </View>;
  })}</>;
}

export function AcceptedAgreement() {
  const receipt = useContext(Receipt);
  return <>
    {receipt && <Text style={type.caption}>Version {receipt.version} · Accepted on this device {new Date(receipt.acceptedAt).toLocaleString()}</Text>}
    <Clauses />
  </>;
}

// The signed-in navigation tree is mounted only after this account's receipt has been read or saved.
export function AgreementGate({ owner, children }: { owner: string; children: ReactNode }) {
  const { session, signOut } = useAuth();
  const [receipt, setReceipt] = useState<Acceptance | null>(null);
  const [status, setStatus] = useState<"checking" | "ready" | "failed">("checking");
  const [selected, setSelected] = useState<Clause[]>([]);
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  const pending = useRef(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (status !== "checking") return;
    let active = true;
    loadSetting<Acceptance>("agreement", owner).then((saved) => {
      if (!active) return;
      if (isCurrentAgreement(saved)) setReceipt(saved);
      setStatus("ready");
    }).catch(() => { if (active) setStatus("failed"); });
    return () => { active = false; };
  }, [owner, status]);

  async function decide(action: "accept" | "decline") {
    if (pending.current || (action === "accept" && (status !== "ready" || !allChecked(selected)))) return;
    pending.current = true;
    setBusy(action);
    setError("");
    try {
      if (action === "decline") { await signOut(); return; }
      const next = { version: AGREEMENT_VERSION, acceptedAt: new Date().toISOString(), clauses: selected };
      await saveSetting("agreement", next, owner);
      setReceipt(next);
    } catch {
      setError(action === "accept" ? "Could not save your acceptance on this device. Please try again." : "Could not sign out. Please try again.");
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  if (receipt) return <Receipt.Provider value={receipt}>{children}</Receipt.Provider>;
  return <SafeAreaView style={styles.screen}>
    <StatusBar style="dark" />
    {status === "checking" ? <ActivityIndicator style={styles.flex} size="large" color={palette.navy} /> :
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={type.label}>PSPACE LOGBOOK  /  VERSION {AGREEMENT_VERSION}</Text>
        <Text accessibilityRole="header" style={type.title}>Logbook agreement</Text>
        <Text style={type.caption}>{session?.user.email}</Text>
        {status === "failed" ? <>
          <Text accessibilityRole="alert" style={type.body}>We could not check the agreement saved on this device.</Text>
        </> : <>
          <Text style={type.body}>Read and check all three sections to continue. Your choice is saved for this account on this device.</Text>
          <Clauses selected={selected} disabled={!!busy} toggle={(id) => setSelected((items) => items.includes(id) ? items.filter((item) => item !== id) : [...items, id])} />
        </>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        <ActionRow>
          <AppButton label="Decline and Sign Out" variant="outline" disabled={!!busy} loading={busy === "decline"} onPress={() => { void decide("decline"); }} />
          {status === "failed"
            ? <AppButton label="Try Again" onPress={() => setStatus("checking")} disabled={!!busy} />
            : <AppButton label="Accept and Continue" disabled={!allChecked(selected) || !!busy} loading={busy === "accept"} onPress={() => { void decide("accept"); }} />}
        </ActionRow>
      </ScrollView>}
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: palette.background },
  flex: { flex: 1 },
  content: { width: "100%", maxWidth: 620, alignSelf: "center", padding: 20, gap: 14 },
  section: { gap: 10 },
  // A checked section turns navy-tinted, since cards no longer carry an outline to recolour.
  checked: { backgroundColor: palette.tint },
  check: { flexDirection: "row", gap: 12, alignItems: "center", minHeight: 48, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: palette.divider },
  error: { ...type.body, color: palette.danger },
});
