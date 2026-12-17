import { Ionicons } from "@expo/vector-icons";
import * as ImagePicker from "expo-image-picker";
import React, { useState } from "react";
import {
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppModal as Modal } from "@/components/ui/app-modal";
import Svg, { Circle, Ellipse, Path } from "react-native-svg";

import { AppButton, AppScreen, FormField, InfoBox } from "@/components/ui/app-ui";
import { font, palette, surfaces, type } from "@/constants/ui";
import { useRouter } from "expo-router";
import { useFlights } from "@/context/flight-context";
import { useLogbookRecords } from "@/context/logbook-records-context";
import { useProfile } from "@/context/profile-context";
import { useAuth } from "@/context/auth-context";
import { DecisionModal } from "@/components/ui/decision-modal";
import { DateField } from "@/components/ui/date-field";
import type { LocalProfile } from "@/types/records";
import { isCompactWidth } from "@/utils/responsive-layout";

function CadetAvatar({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Circle cx="50" cy="50" r="50" fill={palette.soft} />
      <Ellipse cx="50" cy="58" rx="26" ry="28" fill="#F0B088" />
      <Path d="M22 46 C22 20, 78 20, 78 46 C78 32, 66 24, 50 24 C34 24, 22 32, 22 46 Z" fill="#2B2118" />
      <Path d="M24 44 C20 54, 22 66, 30 72 C26 62, 27 50, 30 44 Z" fill="#2B2118" />
      <Path d="M76 44 C80 54, 78 66, 70 72 C74 62, 73 50, 70 44 Z" fill="#2B2118" />
      <Path d="M34 74 C40 82, 60 82, 66 74 C64 66, 58 62, 50 62 C42 62, 36 66, 34 74 Z" fill="#8B5A2B" />
    </Svg>
  );
}

type MenuItem = {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
};

const onNavyMuted = palette.onNavyMuted;

/** A white card of rows split by hairlines, with a small caps label above it. */
function MenuGroup({ title, children }: { title: string; children: React.ReactNode }) {
  const rows = React.Children.toArray(children);
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
      <View style={styles.group}>
        {rows.map((row, index) => <View key={index}>{index > 0 && <View style={styles.hairline} />}{row}</View>)}
      </View>
    </View>
  );
}

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const compact = isCompactWidth(width, fontScale);
  const { flights } = useFlights();
  const { pilotDetails } = useLogbookRecords();
  const { profile, isLoading, error, reload, updateProfile } = useProfile();
  const { signOut } = useAuth();
  const [logoutVisible, setLogoutVisible] = useState(false);
  const [logoutBusy, setLogoutBusy] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const totalMinutes = flights.reduce((total, flight) => total + flight.durationMinutes, 0);
  const hours = `${Math.floor(totalMinutes / 60)}:${String(totalMinutes % 60).padStart(2, "0")}`;

  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isPickingImage, setIsPickingImage] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [editForm, setEditForm] = useState<LocalProfile>(profile);

  const openEditModal = () => {
    if (isLoading) return;
    setEditForm(profile);
    setSaveError("");
    setIsEditing(true);
  };

  const closeEditModal = () => {
    if (!isSaving && !isPickingImage) setIsEditing(false);
  };

  const handleSave = async () => {
    if (isSaving || isPickingImage || isLoading) return;
    setSaveError("");
    if (!editForm.firstName?.trim() || !editForm.lastName?.trim()) {
      setSaveError("First and last name are required.");
      return;
    }

    setIsSaving(true);
    try {
      await updateProfile(editForm);
      setIsEditing(false);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : "Your profile could not be saved to PSPACE. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const pickImage = async () => {
    if (isSaving || isPickingImage) return;
    setIsPickingImage(true);
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert("Permission Required", "Please allow access to your photos to update your profile picture.");
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.7,
        base64: Platform.OS === "web",
      });
      if (!result.canceled && result.assets.length > 0) {
        const asset = result.assets[0];
        const uri = Platform.OS === "web" && asset.base64
          ? `data:${asset.mimeType || "image/jpeg"};base64,${asset.base64}`
          : asset.uri;
        setEditForm((current) => ({ ...current, profileImage: uri }));
      }
    } catch {
      Alert.alert("Photo Unavailable", "We couldn't open your photo library. Please try again.");
    } finally {
      setIsPickingImage(false);
    }
  };

  const menuItems: MenuItem[] = [
    { label: "Personal Information", icon: "person-outline", onPress: openEditModal },
    { label: "Licence, Address & Signature", icon: "card-outline", onPress: () => router.push("/pilot_details") },
    { label: "Record History", icon: "time-outline", onPress: () => router.push("/record_history") },
    { label: "Logbook Agreement", icon: "document-text-outline", onPress: () => router.push("/logbook_agreement") },
    { label: "Documents & Certificates", icon: "clipboard-outline" },
    { label: "Schools & Instructors", icon: "school-outline" },
    { label: "Flight Preference", icon: "layers-outline" },
    { label: "Security & Privacy", icon: "shield-checkmark-outline" },
  ];
  const account = menuItems.filter((item) => item.onPress);
  const upcoming = menuItems.filter((item) => !item.onPress);
  const goal = Math.min(100, Math.round(totalMinutes / (45 * 60) * 100));
  const details = [profile.role === "instructor" ? "Instructor" : "Student", profile.academy].filter(Boolean).join(" · ");
  const avatar = (
    <View style={styles.avatarRing}>
      {profile.profileImage ? <Image source={{ uri: profile.profileImage }} style={styles.avatar} /> : <View style={styles.avatarClip}><CadetAvatar size={60} /></View>}
    </View>
  );
  const chevron = <Ionicons color={onNavyMuted} name="chevron-forward" size={20} />;
  const ids = [profile.studentId && "Student ID " + profile.studentId, pilotDetails.licenceNumber && "Licence " + pilotDetails.licenceNumber].filter(Boolean).join(" · ");

  return (
    <AppScreen title="Profile" tab="profile" muted>
      {!!error && !isEditing && (
        <View style={styles.errorBlock}>
          <InfoBox>{error}</InfoBox>
          <AppButton label="Retry" variant="outline" onPress={() => { void reload(); }} loading={isLoading} />
        </View>
      )}
      <View style={styles.header}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityLabel="Edit your profile"
          accessibilityState={{ disabled: isLoading }}
          disabled={isLoading}
          style={[styles.identity, compact && styles.compactIdentity]}
          activeOpacity={0.8}
          onPress={openEditModal}
        >
          {compact ? <View style={styles.identityTopRow}>{avatar}{chevron}</View> : avatar}
          <View style={compact ? styles.compactIdentityText : styles.identityText}>
            <Text style={styles.name}>{profile.fullName}</Text>
            {!!details && <Text style={styles.onNavy}>{details}</Text>}
            {!!profile.email && <Text style={styles.onNavy} numberOfLines={1}>{profile.email}</Text>}
            {!!ids && <Text style={styles.onNavy}>{ids}</Text>}
          </View>
          {!compact && chevron}
        </TouchableOpacity>
        <View style={styles.stats}>
          {[["Hours", hours], ["Flights", String(flights.length)], ["PPL goal", goal + "%"]].map(([label, value], index) => (
            <View key={label} style={[styles.statCell, index > 0 && styles.statDivider]} accessible accessibilityLabel={label + ": " + value}>
              <Text style={[styles.statValue, label === "PPL goal" && styles.statAccent]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
              <Text style={styles.statLabel}>{label}</Text>
            </View>
          ))}
        </View>
      </View>

      <MenuGroup title="Account">
        {account.map((item) => (
          <TouchableOpacity
            key={item.label}
            accessibilityRole="button"
            accessibilityState={{ disabled: isLoading }}
            style={styles.row}
            activeOpacity={0.6}
            disabled={isLoading}
            onPress={item.onPress}
          >
            <View style={styles.iconBubble}><Ionicons color={palette.navy} name={item.icon} size={19} /></View>
            <Text style={[type.label, styles.flex]}>{item.label}</Text>
            <Ionicons color={palette.muted} name="chevron-forward" size={18} />
          </TouchableOpacity>
        ))}
      </MenuGroup>

      <MenuGroup title="Coming soon">
        {upcoming.map((item) => (
          <View key={item.label} style={styles.row} accessible accessibilityLabel={item.label + ", coming soon"}>
            <View style={[styles.iconBubble, styles.iconBubbleMuted]}><Ionicons color={palette.muted} name={item.icon} size={19} /></View>
            <Text style={[type.label, styles.muted, styles.flex]}>{item.label}</Text>
            <View style={styles.soonPill}><Text style={styles.soonText}>Soon</Text></View>
          </View>
        ))}
      </MenuGroup>

      <View style={styles.group}>
        <TouchableOpacity accessibilityRole="button" style={styles.signOut} activeOpacity={0.6} onPress={() => { setLogoutError(""); setLogoutVisible(true); }}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </View>
      <DecisionModal visible={logoutVisible} title="Sign out of Logbook?" description="Your aircraft and flights stay on this device, separate from other PSPACE accounts." icon="log-out-outline" primaryLabel="Sign Out" onPrimary={() => { setLogoutBusy(true); void signOut().catch((cause) => setLogoutError(cause.message)).finally(() => setLogoutBusy(false)); }} secondaryLabel="Cancel" onSecondary={() => setLogoutVisible(false)} loading={logoutBusy} error={logoutError} />

      <Modal animationType="slide" transparent statusBarStyle="dark" visible={isEditing} onRequestClose={closeEditModal}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={[styles.modalOverlay, { paddingTop: insets.top + 12 }]}
        >
          <View style={styles.modalContent} accessibilityViewIsModal>
            <ScrollView
              contentContainerStyle={[styles.modalScroll, { paddingBottom: Math.max(insets.bottom, 20) }]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.modalHeader}>
                <Text style={[type.heading, styles.flex]}>Edit Profile</Text>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Close profile editor"
                  accessibilityState={{ disabled: isSaving || isPickingImage }}
                  disabled={isSaving || isPickingImage}
                  style={styles.iconButton}
                  onPress={closeEditModal}
                >
                  <Ionicons color={palette.navy} name="close" size={26} />
                </TouchableOpacity>
              </View>

              <View style={styles.photoSection}>
                <TouchableOpacity
                  accessibilityRole="button"
                  accessibilityLabel="Change profile photo"
                  accessibilityState={{ disabled: isSaving || isPickingImage }}
                  disabled={isSaving || isPickingImage}
                  style={styles.imagePicker}
                  onPress={pickImage}
                >
                  {editForm.profileImage ? (
                    <Image source={{ uri: editForm.profileImage }} style={styles.avatarEdit} />
                  ) : <CadetAvatar size={100} />}
                  <View style={styles.cameraBadge}>
                    <Ionicons color={palette.surface} name="camera" size={18} />
                  </View>
                </TouchableOpacity>
                <Text style={type.caption}>{isPickingImage ? "Opening photos..." : "Tap to change photo"}</Text>
              </View>

              <FormField
                label="First Name"
                value={editForm.firstName ?? ""}
                onChangeText={(firstName) => setEditForm((current) => ({ ...current, firstName }))}
                placeholder="First name"
                autoCapitalize="words"
                editable={!isSaving}
              />
              <FormField label="Last Name" value={editForm.lastName ?? ""} onChangeText={(lastName) => setEditForm((current) => ({ ...current, lastName }))} placeholder="Last name" autoCapitalize="words" editable={!isSaving} />
              <FormField
                label="Email"
                value={editForm.email}
                onChangeText={(email) => setEditForm((current) => ({ ...current, email }))}
                placeholder="Email (optional)"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                editable={false}
              />
              <DateField label="Date of Birth" value={editForm.dateOfBirth} onChange={(dateOfBirth) => setEditForm((current) => ({ ...current, dateOfBirth }))} maximumDate={new Date()} disabled={isSaving} />
              <InfoBox>Your name, date of birth, and photo are shared with PSPACE. Email, account type, and school membership are managed by the platform.</InfoBox>

              {!!saveError && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{saveError}</Text>}
              <View style={styles.buttonRow}>
                <View style={styles.flex}><AppButton label="Cancel" variant="outline" onPress={closeEditModal} disabled={isSaving || isPickingImage} /></View>
                <View style={styles.flex}><AppButton label="Save" onPress={handleSave} loading={isSaving} disabled={isPickingImage || isLoading} /></View>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  muted: { color: palette.muted },
  error: { ...type.caption, color: palette.danger },
  errorBlock: { gap: 10 },
  header: { ...surfaces.navyBlock, marginTop: 8 },
  identity: { flexDirection: "row", alignItems: "center", gap: 14 },
  identityText: { flex: 1, minWidth: 0, gap: 2 },
  compactIdentity: { flexDirection: "column", alignItems: "stretch" },
  identityTopRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  compactIdentityText: { minWidth: 0, gap: 2 },
  name: { fontFamily: font.bold, fontSize: 19, lineHeight: 25, color: palette.surface },
  onNavy: { ...type.caption, color: onNavyMuted },
  avatarRing: { width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderColor: palette.amber, alignItems: "center", justifyContent: "center" },
  avatar: { width: 60, height: 60, borderRadius: 30 },
  avatarClip: { width: 60, height: 60, borderRadius: 30, overflow: "hidden" },
  stats: { flexDirection: "row", borderTopWidth: 1, borderTopColor: "rgba(255,255,255,0.16)", paddingTop: 14 },
  statCell: { flex: 1, minWidth: 0, alignItems: "center", gap: 2, paddingHorizontal: 6 },
  statDivider: { borderLeftWidth: 1, borderLeftColor: "rgba(255,255,255,0.16)" },
  statValue: { fontFamily: font.bold, fontSize: 22, lineHeight: 28, color: palette.surface, fontVariant: ["tabular-nums"] },
  statAccent: { color: palette.amber },
  statLabel: { ...type.caption, fontSize: 11, color: onNavyMuted },
  section: { gap: 8 },
  sectionTitle: { fontFamily: font.semibold, fontSize: 11, lineHeight: 16, letterSpacing: 1, textTransform: "uppercase", color: palette.muted, paddingHorizontal: 4 },
  group: { backgroundColor: palette.surface, borderRadius: 14, overflow: "hidden" },
  row: { minHeight: 56, flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 14, paddingVertical: 10 },
  hairline: { height: StyleSheet.hairlineWidth, backgroundColor: palette.divider, marginLeft: 62 },
  iconBubble: { width: 36, height: 36, borderRadius: 18, backgroundColor: palette.tint, alignItems: "center", justifyContent: "center" },
  iconBubbleMuted: { backgroundColor: palette.soft },
  soonPill: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2, backgroundColor: palette.soft },
  soonText: { fontFamily: font.semibold, fontSize: 10, lineHeight: 14, color: palette.muted, letterSpacing: 0.4 },
  signOut: { minHeight: 52, alignItems: "center", justifyContent: "center" },
  signOutText: { fontFamily: font.semibold, fontSize: 14, color: palette.danger },
  modalOverlay: { flex: 1, backgroundColor: "rgba(3,36,81,0.45)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: palette.surface, borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "90%" },
  modalScroll: { padding: 20, gap: 18 },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconButton: { width: 48, height: 48, alignItems: "center", justifyContent: "center" },
  photoSection: { alignItems: "center", gap: 12 },
  imagePicker: { width: 100, height: 100 },
  avatarEdit: { width: 100, height: 100, borderRadius: 50 },
  cameraBadge: { position: "absolute", bottom: 0, right: 0, backgroundColor: palette.navy, width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: palette.surface },
  buttonRow: { flexDirection: "row", gap: 12 },
});
