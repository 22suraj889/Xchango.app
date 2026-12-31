import React, { useState, useContext } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import GoogleSignIn from "./GoogleSignIn";
import { AuthContext } from "../../context/AuthContext";
import AuthForm from "./AuthForm";
import { colors } from "../../theme";

export default function LoginScreen({ navigation }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const { login } = useContext(AuthContext);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert("Error", "Please enter email and password");
      return;
    }

    setLoading(true);
    const result = await login(email, password);
    setLoading(false);

    if (!result.success) {
      Alert.alert("Login Failed", result.error);
    }
  };

  return (
    <AuthForm contentContainerStyle={styles.container}>
      <View style={styles.brandMark} accessible={false} importantForAccessibility="no-hide-descendants">
        <Text style={styles.brandMarkText}>X</Text>
      </View>
      <Text accessibilityRole="header" style={styles.title}>Xchango</Text>
      <Text style={styles.subtitle}>Swap more. Waste less.</Text>

      <View style={styles.formCard}>
        <Text style={styles.formTitle}>Welcome back</Text>
        <Text style={styles.formHint}>Sign in to discover your next great find.</Text>
        <TextInput
          style={styles.input}
          accessibilityLabel="Email"
          placeholder="Email"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <TextInput
          style={styles.input}
          accessibilityLabel="Password"
          placeholder="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
        />

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.button}
          accessibilityLabel="Login"
          accessibilityState={{ busy: loading, disabled: loading || googleLoading }}
          onPress={handleLogin}
          disabled={loading || googleLoading}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.buttonText}>Login</Text>
          )}
        </TouchableOpacity>

        <View style={styles.dividerContainer}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OR</Text>
          <View style={styles.dividerLine} />
        </View>

        <GoogleSignIn disabled={loading} busy={googleLoading} setBusy={setGoogleLoading} />

        <TouchableOpacity
          accessibilityRole="button"
          style={styles.link}
          disabled={loading || googleLoading}
          onPress={() => navigation.navigate("Signup")}
        >
          <Text style={styles.linkText}>Don't have an account? Sign Up</Text>
        </TouchableOpacity>
      </View>
    </AuthForm>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 16,
    backgroundColor: colors.background,
  },
  brandMark: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 12,
    transform: [{ rotate: "-6deg" }],
  },
  brandMarkText: {
    color: colors.surface,
    fontSize: 30,
    fontWeight: "900",
  },
  title: {
    fontSize: 34,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 3,
    color: colors.text,
  },
  subtitle: {
    fontSize: 15,
    textAlign: "center",
    marginBottom: 16,
    color: colors.muted,
  },
  formCard: {
    width: "100%",
    maxWidth: 440,
    padding: 18,
    backgroundColor: colors.surface,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: colors.border,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.08,
    shadowRadius: 20,
    elevation: 4,
  },
  formTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: "800",
    marginBottom: 5,
  },
  formHint: {
    color: colors.muted,
    fontSize: 13,
    marginBottom: 18,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 15,
    borderRadius: 12,
    marginBottom: 15,
    fontSize: 16,
    backgroundColor: colors.background,
    color: colors.text,
  },
  button: {
    backgroundColor: colors.primary,
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  dividerContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 14,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    marginHorizontal: 12,
    color: colors.muted,
    fontSize: 14,
    fontWeight: "600",
  },
  link: {
    marginTop: 8,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  linkText: {
    textAlign: "center",
    color: colors.primary,
    fontSize: 16,
  },
});
