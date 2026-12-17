import { useRouter } from "expo-router";
import React, { useState } from "react";
import { Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { AppButton, FormField, InfoBox } from "@/components/ui/app-ui";
import { AuthError, AuthScreen, authStyles, PasswordField } from "@/components/ui/auth-ui";
import { type } from "@/constants/ui";
import { useAuth } from "@/context/auth-context";
import { platformUrl } from "@/services/auth-api";

export default function LoginScreen() {
  const router = useRouter();
  const { signIn, message } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const login = async () => {
    if (busy) return;
    setError("");
    if (!email.trim() || !password) { setError("Enter your PSPACE email and password."); return; }
    setBusy(true);
    try { await signIn(email, password); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Sign-in failed. Please try again."); }
    finally { setBusy(false); }
  };
  const recover = async () => {
    if (!platformUrl) { setError("Set EXPO_PUBLIC_PSPACE_URL to connect to PSPACE first."); return; }
    try { await Linking.openURL(`${platformUrl}/forgot_password`); }
    catch { setError("Unable to open PSPACE password recovery. Please try again."); }
  };
  const below = <>
    <InfoBox>A PSPACE account is required to use Logbook. Already registered on PSPACE? Your existing account works here.</InfoBox>
    <Text style={[type.caption, styles.center]}>New to PSPACE?</Text>
    <AppButton label="Create an Account" variant="outline" disabled={busy} onPress={() => router.push("/auth/signup")} />
    <Text style={authStyles.note}>Aircraft and flights stay on this device. Your account and profile are managed by PSPACE.</Text>
  </>;
  return <AuthScreen title="Welcome back" subtitle="Sign in with your PSPACE account to open your logbook." below={below}>
    <FormField label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoComplete="email" autoCapitalize="none" autoCorrect={false} editable={!busy} />
    <View>
      <PasswordField value={password} onChangeText={setPassword} placeholder="Enter your password" autoComplete="current-password" returnKeyType="go" onSubmitEditing={() => { void login(); }} editable={!busy} />
      <TouchableOpacity accessibilityRole="link" style={[authStyles.link, styles.forgot]} disabled={busy} onPress={() => { void recover(); }}><Text style={authStyles.linkText}>Forgot password?</Text></TouchableOpacity>
    </View>
    <AuthError message={error || message} />
    <AppButton label="Sign In" onPress={() => { void login(); }} loading={busy} />
  </AuthScreen>;
}
const styles = StyleSheet.create({ center: { textAlign: "center", marginTop: 6, marginBottom: -6 }, forgot: { alignSelf: "flex-end", marginTop: 2 } });
