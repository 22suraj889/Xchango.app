import React, { useState, useContext, useEffect } from "react";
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
import client from "../../api/client";
import AuthForm from "./AuthForm";
import { colors } from "../../theme";
import { retrySeconds, secondsLeft } from "../../utils/otpRetry";

function useResend(destination, verified) {
  const [retry, setRetry] = useState(null);
  const [now, setNow] = useState(Date.now);
  const active = !verified && retry?.destination === destination;
  const seconds = active ? secondsLeft(retry.deadline, now) : 0;
  const waiting = seconds > 0;
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting]);

  function start(response) {
    const sentAt = Date.now();
    setNow(sentAt);
    setRetry({ destination, deadline: sentAt + retrySeconds(response) * 1000 });
  }

  return {
    start,
    waiting,
    label: verified ? "Verified" : waiting ? `Retry ${seconds}s` : active ? "Resend" : "Send OTP",
  };
}

function verificationError(error, fallback) {
  const response = error.response;
  if (response?.status === 429) return `Too many attempts. Try again in ${retrySeconds(response)}s.`;
  if (response?.data?.error === "Invalid OTP.") {
    return "Invalid or expired code. Check it or request a new one.";
  }
  return response?.data?.error || fallback;
}

export default function SignupScreen({ navigation }) {
  // ── Form fields ──
  const [formData, setFormData] = useState({
    username: "",
    email: "",
    password: "",
    phone: "",
    houseNumber: "",
    building: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
    country: "India",
  });

  // ── OTP states ──
  const [emailOtp, setEmailOtp] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [emailOtpError, setEmailOtpError] = useState("");
  const [phoneOtpError, setPhoneOtpError] = useState("");
  const [emailStatus, setEmailStatus] = useState("");
  const [phoneStatus, setPhoneStatus] = useState("");
  const [emailVerified, setEmailVerified] = useState(false);
  const [phoneVerified, setPhoneVerified] = useState(false);
  const [emailVerificationToken, setEmailVerificationToken] = useState("");
  const [phoneVerificationToken, setPhoneVerificationToken] = useState("");
  const emailRetry = useResend(formData.email.trim().toLowerCase(), emailVerified);
  const phoneRetry = useResend(formData.phone.trim().replace(/^\+?91(?=\d{10}$)/, ""), phoneVerified);

  // ── Loading states ──
  const [emailOtpSending, setEmailOtpSending] = useState(false);
  const [phoneOtpSending, setPhoneOtpSending] = useState(false);
  const [emailOtpVerifying, setEmailOtpVerifying] = useState(false);
  const [phoneOtpVerifying, setPhoneOtpVerifying] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const { signup } = useContext(AuthContext);

  const handleChange = (key, value) => {
    setFormData({ ...formData, [key]: value });
  };

  // ── Email OTP ──
  const handleSendEmailOtp = async () => {
    if (emailRetry.waiting) return;
    setEmailStatus("");
    if (!formData.email) {
      setEmailOtpError("Please enter your email first");
      return;
    }
    setEmailOtpSending(true);
    setEmailOtpError("");
    try {
      const { data } = await client.post("/auth/send-email-otp", { email: formData.email });
      if (data.success) {
        emailRetry.start();
        setEmailOtp("");
        setEmailStatus("OTP sent to your email.");
      }
    } catch (error) {
      if (error.response?.status === 429) {
        emailRetry.start(error.response);
        setEmailOtpError("Too many requests. Wait before sending another code.");
      } else {
        setEmailOtpError(error.response?.data?.error || "Failed to send email OTP");
      }
    } finally {
      setEmailOtpSending(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    setEmailStatus("");
    setEmailOtpError("");
    if (!emailOtp) {
      setEmailOtpError("Please enter the email OTP");
      return;
    }
    setEmailOtpVerifying(true);
    try {
      const { data } = await client.post("/auth/verify-email-otp", {
        email: formData.email,
        otp: emailOtp,
      });
      if (data.success) {
        setEmailVerified(true);
        setEmailVerificationToken(data.token);
        setEmailStatus("Email verified!");
      }
    } catch (error) {
      setEmailOtpError(verificationError(error, "Invalid email OTP"));
    } finally {
      setEmailOtpVerifying(false);
    }
  };

  // ── Phone OTP ──
  const handleSendPhoneOtp = async () => {
    if (phoneRetry.waiting) return;
    setPhoneStatus("");
    if (!formData.phone) {
      setPhoneOtpError("Please enter your phone number first");
      return;
    }
    setPhoneOtpSending(true);
    setPhoneOtpError("");
    try {
      const { data } = await client.post("/auth/send-phone-otp", { phone: formData.phone });
      if (data.success) {
        phoneRetry.start();
        setPhoneOtp("");
        setPhoneStatus("OTP sent to your phone.");
      }
    } catch (error) {
      if (error.response?.status === 429) {
        phoneRetry.start(error.response);
        setPhoneOtpError("Too many requests. Wait before sending another code.");
      } else {
        setPhoneOtpError(error.response?.data?.error || "Failed to send phone OTP");
      }
    } finally {
      setPhoneOtpSending(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    setPhoneStatus("");
    setPhoneOtpError("");
    if (!phoneOtp) {
      setPhoneOtpError("Please enter the phone OTP");
      return;
    }
    setPhoneOtpVerifying(true);
    try {
      const { data } = await client.post("/auth/verify-phone-otp", {
        phone: formData.phone,
        otp: phoneOtp,
      });
      if (data.success) {
        setPhoneVerified(true);
        setPhoneVerificationToken(data.token);
        setPhoneStatus("Phone verified!");
      }
    } catch (error) {
      setPhoneOtpError(verificationError(error, "Invalid phone OTP"));
    } finally {
      setPhoneOtpVerifying(false);
    }
  };

  // ── Signup ──
  const handleSignup = async () => {
    const { username, password, houseNumber, building, city, state, pincode } = formData;

    if (!username || !password || !houseNumber || !building || !city || !state || !pincode) {
      Alert.alert("Error", "Please fill in all required fields");
      return;
    }
    if (!emailVerified) {
      Alert.alert("Error", "Please verify your email first");
      return;
    }
    if (!phoneVerified) {
      Alert.alert("Error", "Please verify your phone number first");
      return;
    }

    setLoading(true);
    const result = await signup({
      ...formData,
      emailVerificationToken,
      phoneVerificationToken,
    });
    setLoading(false);

    if (!result.success) {
      Alert.alert("Signup Failed", result.error);
    }
  };

  const canSubmit = emailVerified && phoneVerified && !loading && !googleLoading;

  return (
    <AuthForm contentContainerStyle={styles.container}>
      <Text accessibilityRole="header" style={styles.title}>Create Account</Text>
      <Text style={styles.subtitle}>
        Join the community and give good things a second life.
      </Text>

      {/* ── Basic Info ── */}
      <Text style={styles.sectionTitle}>Account Details</Text>
      <TextInput
        style={styles.input}
        accessibilityLabel="Username"
        placeholder="Username"
        value={formData.username}
        onChangeText={(t) => handleChange("username", t)}
        autoCapitalize="none"
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="Password"
        placeholder="Password"
        value={formData.password}
        onChangeText={(t) => handleChange("password", t)}
        secureTextEntry
      />

      {/* ── Email with OTP ── */}
      <Text style={styles.sectionTitle}>
        Email Verification {emailVerified && "✅"}
      </Text>
      <View style={styles.otpRow}>
        <TextInput
          style={[styles.input, styles.otpInput]}
          accessibilityLabel="Email"
          placeholder="Email"
          value={formData.email}
          onChangeText={(t) => {
            handleChange("email", t);
            setEmailOtpError("");
            setEmailStatus("");
            setEmailOtp("");
          }}
          keyboardType="email-address"
          autoCapitalize="none"
          editable={!emailVerified && !emailOtpSending && !emailOtpVerifying}
        />
        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.otpButton, (emailVerified || emailRetry.waiting) && styles.disabledButton]}
          accessibilityLabel={emailRetry.label + " (email)"}
          onPress={handleSendEmailOtp}
          disabled={emailOtpSending || emailOtpVerifying || emailVerified || emailRetry.waiting}
        >
          {emailOtpSending ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.otpButtonText}>{emailRetry.label}</Text>
          )}
        </TouchableOpacity>
      </View>
      {emailOtpError ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {emailOtpError}
        </Text>
      ) : emailStatus ? (
        <Text style={styles.statusText} accessibilityLiveRegion="polite" role="status">
          {emailStatus}
        </Text>
      ) : null}
      {!emailVerified && (
        <View style={styles.otpRow}>
          <TextInput
            style={[styles.input, styles.otpInput]}
            accessibilityLabel="Email OTP"
            placeholder="Email OTP"
            value={emailOtp}
            onChangeText={setEmailOtp}
            keyboardType="number-pad"
            maxLength={6}
          />
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.verifyButton}
            accessibilityLabel="Verify email OTP"
            onPress={handleVerifyEmailOtp}
            disabled={emailOtpSending || emailOtpVerifying}
          >
            {emailOtpVerifying ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.otpButtonText}>Verify</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* ── Phone with OTP ── */}
      <Text style={styles.sectionTitle}>
        Phone Verification {phoneVerified && "✅"}
      </Text>
      <View style={styles.otpRow}>
        <TextInput
          style={[styles.input, styles.otpInput]}
          accessibilityLabel="Phone (10 digits or +91)"
          placeholder="Phone (10 digits or +91)"
          value={formData.phone}
          onChangeText={(t) => {
            handleChange("phone", t);
            setPhoneOtpError("");
            setPhoneStatus("");
            setPhoneOtp("");
          }}
          keyboardType="phone-pad"
          editable={!phoneVerified && !phoneOtpSending && !phoneOtpVerifying}
        />
        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.otpButton, (phoneVerified || phoneRetry.waiting) && styles.disabledButton]}
          accessibilityLabel={phoneRetry.label + " (phone)"}
          onPress={handleSendPhoneOtp}
          disabled={phoneOtpSending || phoneOtpVerifying || phoneVerified || phoneRetry.waiting}
        >
          {phoneOtpSending ? (
            <ActivityIndicator color="#fff" size="small" />
          ) : (
            <Text style={styles.otpButtonText}>{phoneRetry.label}</Text>
          )}
        </TouchableOpacity>
      </View>
      {phoneOtpError ? (
        <Text style={styles.errorText} accessibilityRole="alert">
          {phoneOtpError}
        </Text>
      ) : phoneStatus ? (
        <Text style={styles.statusText} accessibilityLiveRegion="polite" role="status">
          {phoneStatus}
        </Text>
      ) : null}
      {!phoneVerified && (
        <View style={styles.otpRow}>
          <TextInput
            style={[styles.input, styles.otpInput]}
            accessibilityLabel="Phone OTP"
            placeholder="Phone OTP"
            value={phoneOtp}
            onChangeText={setPhoneOtp}
            keyboardType="number-pad"
            maxLength={6}
          />
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.verifyButton}
            accessibilityLabel="Verify phone OTP"
            onPress={handleVerifyPhoneOtp}
            disabled={phoneOtpSending || phoneOtpVerifying}
          >
            {phoneOtpVerifying ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.otpButtonText}>Verify</Text>
            )}
          </TouchableOpacity>
        </View>
      )}

      {/* ── Address ── */}
      <Text style={styles.sectionTitle}>Address</Text>
      <TextInput
        style={styles.input}
        accessibilityLabel="House Number (required)"
        placeholder="House Number *"
        value={formData.houseNumber}
        onChangeText={(t) => handleChange("houseNumber", t)}
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="Building / Apartment (required)"
        placeholder="Building / Apartment *"
        value={formData.building}
        onChangeText={(t) => handleChange("building", t)}
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="Landmark (optional)"
        placeholder="Landmark (optional)"
        value={formData.landmark}
        onChangeText={(t) => handleChange("landmark", t)}
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="City (required)"
        placeholder="City *"
        value={formData.city}
        onChangeText={(t) => handleChange("city", t)}
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="State (required)"
        placeholder="State *"
        value={formData.state}
        onChangeText={(t) => handleChange("state", t)}
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="Pincode (required)"
        placeholder="Pincode *"
        value={formData.pincode}
        onChangeText={(t) => handleChange("pincode", t)}
        keyboardType="number-pad"
      />
      <TextInput
        style={styles.input}
        accessibilityLabel="Country"
        placeholder="Country"
        value={formData.country}
        onChangeText={(t) => handleChange("country", t)}
      />

      {/* ── Submit ── */}
      <TouchableOpacity
        accessibilityRole="button"
        style={[styles.button, !canSubmit && styles.disabledButton]}
        accessibilityLabel="Create Account"
        onPress={handleSignup}
        disabled={!canSubmit}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Create Account</Text>
        )}
      </TouchableOpacity>

      {/* ── Google ── */}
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
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.linkText}>Already have an account? Login</Text>
      </TouchableOpacity>
    </AuthForm>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
    padding: 24,
    paddingTop: 20,
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 6,
    color: colors.text,
  },
  subtitle: {
    color: colors.muted,
    textAlign: "center",
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 20,
    paddingHorizontal: 12,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
    fontSize: 15,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  otpRow: {
    flexWrap: "wrap",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginBottom: 12,
  },
  otpInput: {
    flexGrow: 1,
    flexBasis: 196,
    marginBottom: 0,
  },
  statusText: {
    color: "#176539",
    fontSize: 13,
    marginBottom: 8,
  },
  errorText: {
    color: "#B00020",
    fontSize: 13,
    marginBottom: 8,
  },
  otpButton: {
    minHeight: 48,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 90,
  },
  verifyButton: {
    minHeight: 48,
    backgroundColor: colors.success,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 8,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 90,
  },
  otpButtonText: {
    color: "#fff",
    fontSize: 14,
    fontWeight: "600",
  },
  button: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: colors.primary,
    padding: 15,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 15,
  },
  disabledButton: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  dividerContainer: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 20,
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
    marginBottom: 40,
    alignItems: "center",
  },
  linkText: {
    textAlign: "center",
    color: colors.primary,
    fontSize: 16,
  },
});
