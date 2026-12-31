import React, { useState, useContext } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { AuthContext } from "../../context/AuthContext";
import client from "../../api/client";
import AuthForm from "./AuthForm";
import { colors } from "../../theme";

export default function CompleteProfileScreen() {
  const { user, completeProfile, logout } = useContext(AuthContext);
  const existingPhoneVerified = Boolean(user?.phone && user.phoneVerified === true);

  const [formData, setFormData] = useState({
    phone: user?.phone || "",
    houseNumber: "",
    building: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
    country: "India",
  });

  const [loading, setLoading] = useState(false);
  const [phoneOtp, setPhoneOtp] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState("");
  const [otpError, setOtpError] = useState("");
  const [profileError, setProfileError] = useState("");
  const phoneVerified = existingPhoneVerified || Boolean(phoneVerificationToken);

  const handleChange = (key, value) => {
    if (loading) return;
    setProfileError("");
    setFormData(prev => ({ ...prev, [key]: value }));
  };

  const handleSendOtp = async () => {
    if (loading || phoneVerified) return;
    setOtpError("");
    if (!formData.phone || formData.phone.length < 10) {
      setOtpError("Please enter a valid phone number.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await client.post("/auth/send-phone-otp", {
        phone: formData.phone,
      });
      if (data.success) {
        setOtpSent(true);
        setPhoneOtp("");
      }
    } catch (error) {
      setOtpError(error.response?.data?.error || "Failed to send OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (loading || phoneVerified) return;
    setOtpError("");
    if (!phoneOtp) {
      setOtpError("Please enter the OTP.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await client.post("/auth/verify-phone-otp", {
        phone: formData.phone,
        otp: phoneOtp,
      });
      if (data.success) {
        setPhoneVerificationToken(data.token);
        setPhoneOtp("");
      }
    } catch (error) {
      setOtpError(error.response?.data?.error || "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (loading) return;
    const { phone, ...address } = formData;
    const { houseNumber, building, city, state, pincode } = address;

    if (!phoneVerified) {
      setOtpError("Please verify your phone number first.");
      return;
    }

    if (!houseNumber || !building || !city || !state || !pincode) {
      setProfileError("Please fill in all required address fields.");
      return;
    }

    setLoading(true);
    setProfileError("");
    try {
      // A saved verified phone is unchanged. Only a new phone needs a fresh proof.
      const result = await completeProfile(existingPhoneVerified
        ? address
        : { ...address, phone, phoneVerificationToken });
      if (!result?.success) setProfileError(result?.error || "Failed to save profile.");
    } catch {
      setProfileError("Failed to save profile. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthForm contentContainerStyle={styles.container} standalone>
      <Text accessibilityRole="header" style={styles.title}>Complete Your Profile</Text>
      <Text style={styles.subtitle}>
        Please verify your phone and add your address to start using Xchango.
      </Text>

      {/* --- Phone Verification Section --- */}
      <View style={styles.sectionContainer}>
        <Text style={styles.sectionTitle}>1. Mobile Number</Text>
        
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flexGrow: 1, flexBasis: 196, marginBottom: 0 }]}
            accessibilityLabel="Phone Number (required)"
            placeholder="Phone Number *"
            value={formData.phone}
            onChangeText={(t) => {
              handleChange("phone", t);
              setOtpError("");
              setPhoneOtp("");
              setPhoneVerificationToken("");
              setOtpSent(false);
            }}
            keyboardType="phone-pad"
            editable={!phoneVerified && !loading}
          />
          {!phoneVerified && (
            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.smallButton, loading && styles.disabledButton]}
              onPress={handleSendOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.buttonText}>{otpSent ? "Resend" : "Send OTP"}</Text>
              )}
            </TouchableOpacity>
          )}
        </View>

        {otpSent && !phoneVerified && (
          <View style={[styles.row, { marginTop: 10 }]}>
            <TextInput
              style={[styles.input, { flexGrow: 1, flexBasis: 196, marginBottom: 0 }]}
              accessibilityLabel="Enter OTP"
              placeholder="Enter OTP"
              value={phoneOtp}
              onChangeText={value => {
                setOtpError("");
                setPhoneOtp(value);
              }}
              keyboardType="number-pad"
              editable={!loading}
              maxLength={6}
            />
            <TouchableOpacity
              accessibilityRole="button"
              style={[styles.smallButton, { backgroundColor: "#34C759" }, loading && styles.disabledButton]}
              onPress={handleVerifyOtp}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#fff" size="small" />
              ) : (
                <Text style={styles.buttonText}>Verify</Text>
              )}
            </TouchableOpacity>
          </View>
        )}

        {otpError ? (
          <Text style={styles.error} accessibilityRole="alert">{otpError}</Text>
        ) : phoneVerified || otpSent ? (
          <Text style={styles.verifiedText} accessibilityLiveRegion="polite" role="status">
            {phoneVerified ? "✅ Phone Verified" : "Check your phone for the OTP code."}
          </Text>
        ) : null}
      </View>

      {/* --- Address Section --- */}
      <View style={[styles.sectionContainer, { opacity: phoneVerified ? 1 : 0.5 }]} pointerEvents={phoneVerified ? "auto" : "none"}>
        <Text style={styles.sectionTitle}>2. Address Details</Text>
        <TextInput
          style={styles.input}
          editable={phoneVerified && !loading}
          accessibilityLabel="House Number (required)"
          placeholder="House Number *"
          value={formData.houseNumber}
          onChangeText={(t) => handleChange("houseNumber", t)}
        />
        <TextInput
          style={styles.input}
          editable={phoneVerified && !loading}
          accessibilityLabel="Building / Apartment (required)"
          placeholder="Building / Apartment *"
          value={formData.building}
          onChangeText={(t) => handleChange("building", t)}
        />
        <TextInput
          style={styles.input}
          editable={phoneVerified && !loading}
          accessibilityLabel="Landmark (optional)"
          placeholder="Landmark (optional)"
          value={formData.landmark}
          onChangeText={(t) => handleChange("landmark", t)}
        />
        <TextInput
          style={styles.input}
          editable={phoneVerified && !loading}
          accessibilityLabel="City (required)"
          placeholder="City *"
          value={formData.city}
          onChangeText={(t) => handleChange("city", t)}
        />
        <TextInput
          style={styles.input}
          editable={phoneVerified && !loading}
          accessibilityLabel="State (required)"
          placeholder="State *"
          value={formData.state}
          onChangeText={(t) => handleChange("state", t)}
        />
        <TextInput
          style={styles.input}
          editable={phoneVerified && !loading}
          accessibilityLabel="Pincode (required)"
          placeholder="Pincode *"
          value={formData.pincode}
          onChangeText={(t) => handleChange("pincode", t)}
          keyboardType="number-pad"
        />
        <TextInput
          style={styles.input}
          editable={phoneVerified && !loading}
          accessibilityLabel="Country"
          placeholder="Country"
          value={formData.country}
          onChangeText={(t) => handleChange("country", t)}
        />
      </View>

      {profileError ? (
        <Text style={styles.error} accessibilityRole="alert">{profileError}</Text>
      ) : null}
      <TouchableOpacity
        accessibilityRole="button"
        style={[styles.button, (!phoneVerified || loading) && styles.disabledButton]}
        accessibilityLabel="Save and continue"
        onPress={handleSubmit}
        disabled={!phoneVerified || loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Save & Continue</Text>
        )}
      </TouchableOpacity>
      <TouchableOpacity
        accessibilityRole="button"
        onPress={logout}
        disabled={loading}
        style={loading && styles.disabledButton}
      >
        <Text style={styles.signOut}>Sign out</Text>
      </TouchableOpacity>
    </AuthForm>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 24,
    paddingTop: 20,
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 30,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
    color: colors.text,
  },
  subtitle: {
    fontSize: 15,
    textAlign: "center",
    marginBottom: 25,
    color: colors.muted,
    paddingHorizontal: 14,
    lineHeight: 22,
  },
  sectionContainer: {
    marginBottom: 20,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "bold",
    color: colors.text,
    marginBottom: 14,
  },
  row: {
    flexWrap: "wrap",
    gap: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
    fontSize: 15,
    backgroundColor: colors.background,
    color: colors.text,
  },
  smallButton: {
    backgroundColor: colors.primary,
    padding: 14,
    borderRadius: 12,
    minHeight: 48,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 90,
  },
  button: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: colors.primary,
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
    marginBottom: 30,
  },
  disabledButton: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
  signOut: {
    color: colors.primary,
    textAlign: "center",
    padding: 12,
    fontWeight: "600",
  },
  error: { color: "#B00020", marginTop: 8 },
  verifiedText: {
    color: "#176539",
    marginTop: 8,
    fontWeight: "bold",
  },
});
