import React, { useContext, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Platform, StyleSheet, Text, TouchableOpacity } from "react-native";
import * as Google from "expo-auth-session/providers/google";
import { makeRedirectUri } from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { AuthContext } from "../../context/AuthContext";
import { colors } from "../../theme";

WebBrowser.maybeCompleteAuthSession();

const clientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID?.trim();
const failure = "Google sign-in failed. Please try again.";

export default function GoogleSignIn(props) {
  // Expo requires a client ID when the hook mounts, even before a button press.
  if (!clientId) {
    return (
      <Text accessibilityRole="alert" style={styles.error}>
        Google sign-in is unavailable. Please use email and password.
      </Text>
    );
  }
  return <ConfiguredGoogleSignIn {...props} />;
}

function ConfiguredGoogleSignIn({ disabled, busy, setBusy }) {
  const { googleLogin } = useContext(AuthContext);
  const [error, setError] = useState("");
  const pending = useRef(false);
  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    clientId,
    redirectUri: Platform.OS === "web" ? window.location.origin : makeRedirectUri({ scheme: "xchango" }),
  });

  useEffect(() => {
    // The native prompt returns a code first. Expo publishes the exchanged
    // ID token on the hook response. Consume each prompt only once.
    if (!pending.current || !response) return;
    pending.current = false;
    const idToken = response.params?.id_token || response.authentication?.idToken;
    if (response.type !== "success" || !idToken) {
      setBusy(false);
      if (!["cancel", "dismiss"].includes(response.type)) {
        setError(response.type === "success" ? "Google did not return an ID token. Please try again." : failure);
      }
      return;
    }
    googleLogin(idToken)
      .then(result => {
        if (!result?.success) setError(result?.error || failure);
      })
      .catch(() => setError(failure))
      .finally(() => setBusy(false));
  }, [response, googleLogin, setBusy]);

  const signIn = async () => {
    if (!request || pending.current || disabled || busy) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await promptAsync();
      if (result.type === "success") return;
      if (!["cancel", "dismiss"].includes(result.type)) setError(failure);
    } catch {
      setError(failure);
    }
    pending.current = false;
    setBusy(false);
  };

  return (
    <>
      <TouchableOpacity
        style={styles.button}
        accessibilityRole="button"
        accessibilityLabel="Continue with Google"
        disabled={!request || disabled || busy}
        onPress={signIn}
      >
        {busy ? <ActivityIndicator color="#333" /> : (
          <>
            <Text style={styles.icon}>G</Text>
            <Text style={styles.label}>Continue with Google</Text>
          </>
        )}
      </TouchableOpacity>
      {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
    </>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    borderRadius: 12,
  },
  icon: { fontSize: 20, fontWeight: "bold", color: "#4285F4", marginRight: 10 },
  label: { flexShrink: 1, textAlign: "center", fontSize: 16, fontWeight: "600", color: colors.text },
  error: { color: "#B00020", marginTop: 8, textAlign: "center" },
});
