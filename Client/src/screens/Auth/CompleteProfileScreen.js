import React, { useState, useContext } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  ScrollView,
} from "react-native";
import { AuthContext } from "../../context/AuthContext";
import client from "../../api/client";
import { colors } from "../../theme";

export default function CompleteProfileScreen() {
  const { user, completeProfile } = useContext(AuthContext);

  const [formData, setFormData] = useState({
    phone: "",
    phoneVerificationToken: "",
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
  const [phoneVerified, setPhoneVerified] = useState(false);

  // If the user already has a phone (not a Google Auth user, or somehow already set),
  // we can pre-verify them. But usually Google users won't have it.
  React.useEffect(() => {
    if (user?.phone) {
      setFormData((prev) => ({ ...prev, phone: user.phone }));
      setPhoneVerified(true);
    }
  }, [user]);

  const handleChange = (key, value) => {
    setFormData({ ...formData, [key]: value });
  };

  const handleSendOtp = async () => {
    if (!formData.phone || formData.phone.length < 10) {
      Alert.alert("Error", "Please enter a valid phone number.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await client.post("/auth/send-phone-otp", {
        phone: formData.phone,
      });
      if (data.success) {
        setOtpSent(true);
        Alert.alert("OTP Sent", "Check your phone for the OTP code.");
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Failed to send OTP.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!phoneOtp) {
      Alert.alert("Error", "Please enter the OTP.");
      return;
    }
    setLoading(true);
    try {
      const { data } = await client.post("/auth/verify-phone-otp", {
        phone: formData.phone,
        otp: phoneOtp,
      });
      if (data.success) {
        setPhoneVerified(true);
        handleChange("phoneVerificationToken", data.token);
        Alert.alert("Success", "Phone number verified!");
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async () => {
    const { phone, houseNumber, building, city, state, pincode } = formData;

    if (!phoneVerified) {
      Alert.alert("Error", "Please verify your phone number first.");
      return;
    }

    if (!houseNumber || !building || !city || !state || !pincode) {
      Alert.alert("Error", "Please fill in all required address fields.");
      return;
    }

    setLoading(true);
    const result = await completeProfile(formData);
    setLoading(false);

    if (!result.success) {
      Alert.alert("Error", result.error);
    }
    // On success, AuthContext updates user and App.js will route to home
  };

  return (
    <ScrollView 
      style={{ flex: 1 }}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.title}>Complete Your Profile</Text>
      <Text style={styles.subtitle}>
        Please verify your phone and add your address to start using Xchango.
      </Text>

      {/* --- Phone Verification Section --- */}
      <View style={styles.sectionContainer}>
        <Text style={styles.sectionTitle}>1. Mobile Number</Text>
        
        <View style={styles.row}>
          <TextInput
            style={[styles.input, { flex: 1, marginBottom: 0 }]}
            placeholder="Phone Number *"
            value={formData.phone}
            onChangeText={(t) => {
              handleChange("phone", t);
              setPhoneVerified(false); // reset verification if they type a new number
              setOtpSent(false);
            }}
            keyboardType="phone-pad"
            editable={!phoneVerified}
          />
          {!phoneVerified && (
            <TouchableOpacity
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
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="Enter OTP"
              value={phoneOtp}
              onChangeText={setPhoneOtp}
              keyboardType="number-pad"
              maxLength={6}
            />
            <TouchableOpacity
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

        {phoneVerified && (
          <Text style={styles.verifiedText}>✅ Phone Verified</Text>
        )}
      </View>

      {/* --- Address Section --- */}
      <View style={[styles.sectionContainer, { opacity: phoneVerified ? 1 : 0.5 }]} pointerEvents={phoneVerified ? "auto" : "none"}>
        <Text style={styles.sectionTitle}>2. Address Details</Text>
        <TextInput
          style={styles.input}
          placeholder="House Number *"
          value={formData.houseNumber}
          onChangeText={(t) => handleChange("houseNumber", t)}
        />
        <TextInput
          style={styles.input}
          placeholder="Building / Apartment *"
          value={formData.building}
          onChangeText={(t) => handleChange("building", t)}
        />
        <TextInput
          style={styles.input}
          placeholder="Landmark (optional)"
          value={formData.landmark}
          onChangeText={(t) => handleChange("landmark", t)}
        />
        <TextInput
          style={styles.input}
          placeholder="City *"
          value={formData.city}
          onChangeText={(t) => handleChange("city", t)}
        />
        <TextInput
          style={styles.input}
          placeholder="State *"
          value={formData.state}
          onChangeText={(t) => handleChange("state", t)}
        />
        <TextInput
          style={styles.input}
          placeholder="Pincode *"
          value={formData.pincode}
          onChangeText={(t) => handleChange("pincode", t)}
          keyboardType="number-pad"
        />
        <TextInput
          style={styles.input}
          placeholder="Country"
          value={formData.country}
          onChangeText={(t) => handleChange("country", t)}
        />
      </View>

      <TouchableOpacity
        style={[styles.button, (!phoneVerified || loading) && styles.disabledButton]}
        onPress={handleSubmit}
        disabled={!phoneVerified || loading}
      >
        {loading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.buttonText}>Save & Continue</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flexGrow: 1,
    width: "100%",
    maxWidth: 720,
    alignSelf: "center",
    padding: 24,
    paddingTop: 36,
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
    flexDirection: "row",
    alignItems: "center",
  },
  input: {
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
    marginLeft: 10,
    justifyContent: "center",
    alignItems: "center",
    minWidth: 90,
  },
  button: {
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
  verifiedText: {
    color: colors.success,
    marginTop: 8,
    fontWeight: "bold",
  },
});
