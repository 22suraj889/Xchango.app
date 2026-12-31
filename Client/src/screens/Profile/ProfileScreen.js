import React, { useState, useContext } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
} from "react-native";
import { AuthContext } from "../../context/AuthContext";
import client from "../../api/client";
import { colors } from "../../theme";

export default function ProfileScreen() {
  const { user, updateUser, logout } = useContext(AuthContext);

  // ─── Username state ───────────────────────────────────────
  const [editingUsername, setEditingUsername] = useState(false);
  const [newUsername, setNewUsername] = useState(user?.username || "");
  const [usernameLoading, setUsernameLoading] = useState(false);

  // ─── Email state ──────────────────────────────────────────
  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState("");
  const [emailOtp, setEmailOtp] = useState("");
  const [emailOtpSent, setEmailOtpSent] = useState(false);
  const [emailLoading, setEmailLoading] = useState(false);

  // ─── Phone state ──────────────────────────────────────────
  const [editingPhone, setEditingPhone] = useState(false);
  const [newPhone, setNewPhone] = useState("");
  const [phoneOtp, setPhoneOtp] = useState("");
  const [phoneOtpSent, setPhoneOtpSent] = useState(false);
  const [phoneLoading, setPhoneLoading] = useState(false);

  // ─── Address state ────────────────────────────────────────
  const [editingAddress, setEditingAddress] = useState(false);
  const [addressLoading, setAddressLoading] = useState(false);
  const [addressFields, setAddressFields] = useState({
    houseNumber: user?.houseNumber || "",
    building: user?.building || "",
    landmark: user?.landmark || "",
    city: user?.city || "",
    state: user?.state || "",
    pincode: user?.pincode || "",
    country: user?.country || "India",
  });

  // ─── Username handlers ────────────────────────────────────
  const handleUpdateUsername = async () => {
    if (!newUsername || newUsername.trim().length < 3) {
      Alert.alert("Error", "Username must be at least 3 characters");
      return;
    }
    setUsernameLoading(true);
    try {
      const { data } = await client.put("/users/update-username", {
        username: newUsername,
      });
      if (data.success) {
        updateUser(data.user);
        setEditingUsername(false);
        Alert.alert("Success", "Username updated.");
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Update failed");
    } finally {
      setUsernameLoading(false);
    }
  };

  // ─── Email handlers ───────────────────────────────────────
  const handleSendEmailOtp = async () => {
    if (!newEmail) {
      Alert.alert("Error", "Please enter a new email address");
      return;
    }
    setEmailLoading(true);
    try {
      const { data } = await client.post("/users/send-email-update-otp", {
        newEmail,
      });
      if (data.success) {
        setEmailOtpSent(true);
        Alert.alert("OTP Sent", "Check your new email for the OTP code.");
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Failed to send OTP");
    } finally {
      setEmailLoading(false);
    }
  };

  const handleVerifyEmailOtp = async () => {
    if (!emailOtp) {
      Alert.alert("Error", "Please enter the OTP");
      return;
    }
    setEmailLoading(true);
    try {
      const { data } = await client.put("/users/update-email", {
        newEmail,
        otp: emailOtp,
      });
      if (data.success) {
        updateUser(data.user);
        setEditingEmail(false);
        setEmailOtpSent(false);
        setNewEmail("");
        setEmailOtp("");
        Alert.alert("Success", "Email updated successfully.");
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Verification failed");
    } finally {
      setEmailLoading(false);
    }
  };

  const cancelEmailEdit = () => {
    setEditingEmail(false);
    setEmailOtpSent(false);
    setNewEmail("");
    setEmailOtp("");
  };

  // ─── Phone handlers ───────────────────────────────────────
  const handleSendPhoneOtp = async () => {
    if (!newPhone) {
      Alert.alert("Error", "Please enter a new phone number");
      return;
    }
    setPhoneLoading(true);
    try {
      const { data } = await client.post("/users/send-phone-update-otp", {
        newPhone,
      });
      if (data.success) {
        setPhoneOtpSent(true);
        Alert.alert("OTP Sent", "Check your new phone for the OTP code.");
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Failed to send OTP");
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    if (!phoneOtp) {
      Alert.alert("Error", "Please enter the OTP");
      return;
    }
    setPhoneLoading(true);
    try {
      const { data } = await client.put("/users/update-phone", {
        newPhone,
        otp: phoneOtp,
      });
      if (data.success) {
        updateUser(data.user);
        setEditingPhone(false);
        setPhoneOtpSent(false);
        setNewPhone("");
        setPhoneOtp("");
        Alert.alert("Success", "Phone number updated successfully.");
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Verification failed");
    } finally {
      setPhoneLoading(false);
    }
  };

  const cancelPhoneEdit = () => {
    setEditingPhone(false);
    setPhoneOtpSent(false);
    setNewPhone("");
    setPhoneOtp("");
  };

  // ─── Address handlers ─────────────────────────────────────
  const handleUpdateAddress = async () => {
    const { houseNumber, building, city, state, pincode } = addressFields;
    if (!houseNumber || !building || !city || !state || !pincode) {
      Alert.alert(
        "Error",
        "House number, building, city, state, and pincode are required."
      );
      return;
    }
    setAddressLoading(true);
    try {
      const { data } = await client.put("/users/update-address", addressFields);
      if (data.success) {
        updateUser(data.user);
        setEditingAddress(false);
        Alert.alert("Success", "Address updated successfully.");
      }
    } catch (error) {
      Alert.alert(
        "Error",
        error.response?.data?.error || "Address update failed"
      );
    } finally {
      setAddressLoading(false);
    }
  };

  const cancelAddressEdit = () => {
    setEditingAddress(false);
    setAddressFields({
      houseNumber: user?.houseNumber || "",
      building: user?.building || "",
      landmark: user?.landmark || "",
      city: user?.city || "",
      state: user?.state || "",
      pincode: user?.pincode || "",
      country: user?.country || "India",
    });
  };

  const updateAddressField = (field, value) => {
    setAddressFields((prev) => ({ ...prev, [field]: value }));
  };

  // ─── Render ───────────────────────────────────────────────
  return (
    <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets>
      {/* Header */}
      <View style={styles.header}>
        {user?.profilePicture ? (
          <Image source={{ uri: user.profilePicture }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.initialCircle]} importantForAccessibility="no-hide-descendants">
            <Text style={styles.initial}>{Array.from(user?.username || "X")[0].toUpperCase()}</Text>
          </View>
        )}
        <Text style={styles.headerName}>{user?.username}</Text>
        <Text style={styles.headerSubtitle}>Your Xchango profile</Text>
      </View>

      {/* ── Username Section ───────────────────────────────── */}
      <View style={styles.section}>
        <Text style={styles.label}>Username</Text>
        {editingUsername ? (
          <View>
            <TextInput
              style={styles.input}
              value={newUsername}
              onChangeText={setNewUsername}
              accessibilityLabel="Enter new username"
              placeholder="Enter new username"
            />
            <View style={styles.buttonRow}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={handleUpdateUsername}
                disabled={usernameLoading}
              >
                {usernameLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>Save</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.secondaryBtn}
                onPress={() => {
                  setEditingUsername(false);
                  setNewUsername(user?.username || "");
                }}
              >
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.displayRow}>
            <Text style={styles.value}>{user?.username}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Edit username"
              style={styles.editTarget}
              onPress={() => setEditingUsername(true)}
            >
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── Email Section ──────────────────────────────────── */}
      <View style={styles.section}>
        <Text style={styles.label}>Email</Text>
        {editingEmail ? (
          <View>
            <TextInput
              style={styles.input}
              value={newEmail}
              onChangeText={setNewEmail}
              accessibilityLabel="Enter new email"
              placeholder="Enter new email"
              keyboardType="email-address"
              autoCapitalize="none"
              editable={!emailOtpSent}
            />
            {!emailOtpSent ? (
              <View style={styles.buttonRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.primaryBtn}
                  onPress={handleSendEmailOtp}
                  disabled={emailLoading}
                >
                  {emailLoading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.btnText}>Send OTP</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.secondaryBtn}
                  onPress={cancelEmailEdit}
                >
                  <Text style={styles.btnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <TextInput
                  style={[styles.input, { marginTop: 10 }]}
                  value={emailOtp}
                  onChangeText={setEmailOtp}
                  accessibilityLabel="Email OTP"
                  placeholder="Enter OTP"
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <View style={styles.buttonRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.primaryBtn}
                    onPress={handleVerifyEmailOtp}
                    disabled={emailLoading}
                  >
                    {emailLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.btnText}>Verify & Update</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.secondaryBtn}
                    onPress={cancelEmailEdit}
                  >
                    <Text style={styles.btnText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.displayRow}>
            <Text style={styles.value}>{user?.email}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Edit email"
              style={styles.editTarget}
              onPress={() => setEditingEmail(true)}
            >
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── Phone Section ──────────────────────────────────── */}
      <View style={styles.section}>
        <Text style={styles.label}>Phone</Text>
        {editingPhone ? (
          <View>
            <TextInput
              style={styles.input}
              value={newPhone}
              onChangeText={setNewPhone}
              accessibilityLabel="Enter new phone number"
              placeholder="Enter new phone number"
              keyboardType="phone-pad"
              editable={!phoneOtpSent}
            />
            {!phoneOtpSent ? (
              <View style={styles.buttonRow}>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.primaryBtn}
                  onPress={handleSendPhoneOtp}
                  disabled={phoneLoading}
                >
                  {phoneLoading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.btnText}>Send OTP</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  accessibilityRole="button"
                  style={styles.secondaryBtn}
                  onPress={cancelPhoneEdit}
                >
                  <Text style={styles.btnText}>Cancel</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <View>
                <TextInput
                  style={[styles.input, { marginTop: 10 }]}
                  value={phoneOtp}
                  onChangeText={setPhoneOtp}
                  accessibilityLabel="Phone OTP"
                  placeholder="Enter OTP"
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <View style={styles.buttonRow}>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.primaryBtn}
                    onPress={handleVerifyPhoneOtp}
                    disabled={phoneLoading}
                  >
                    {phoneLoading ? (
                      <ActivityIndicator color="#fff" />
                    ) : (
                      <Text style={styles.btnText}>Verify & Update</Text>
                    )}
                  </TouchableOpacity>
                  <TouchableOpacity
                    accessibilityRole="button"
                    style={styles.secondaryBtn}
                    onPress={cancelPhoneEdit}
                  >
                    <Text style={styles.btnText}>Cancel</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>
        ) : (
          <View style={styles.displayRow}>
            <Text style={styles.value}>{user?.phone || "Not set"}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel="Edit phone"
              style={styles.editTarget}
              onPress={() => setEditingPhone(true)}
            >
              <Text style={styles.editLink}>Edit</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── Address Section ────────────────────────────────── */}
      <View style={styles.section}>
        <Text style={styles.label}>Address</Text>
        {editingAddress ? (
          <View>
            {[
              { key: "houseNumber", label: "House Number", required: true },
              { key: "building", label: "Building / Apartment", required: true },
              { key: "landmark", label: "Landmark", required: false },
              { key: "city", label: "City", required: true },
              { key: "state", label: "State", required: true },
              { key: "pincode", label: "Pincode", required: true, keyboard: "number-pad" },
              { key: "country", label: "Country", required: false },
            ].map((field) => (
              <View key={field.key} style={styles.addressFieldContainer}>
                <Text style={styles.addressFieldLabel}>
                  {field.label}
                  {field.required ? " *" : ""}
                </Text>
                <TextInput
                  style={styles.input}
                  value={addressFields[field.key]}
                  onChangeText={(val) => updateAddressField(field.key, val)}
                  accessibilityLabel={field.label}
                  placeholder={field.label}
                  keyboardType={field.keyboard || "default"}
                />
              </View>
            ))}
            <View style={styles.buttonRow}>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.primaryBtn}
                onPress={handleUpdateAddress}
                disabled={addressLoading}
              >
                {addressLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.btnText}>Save Address</Text>
                )}
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
                style={styles.secondaryBtn}
                onPress={cancelAddressEdit}
              >
                <Text style={styles.btnText}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View>
            {user?.houseNumber ? (
              <View>
                <Text style={styles.addressText}>
                  {user.houseNumber}, {user.building}
                  {user.landmark ? `, ${user.landmark}` : ""}
                </Text>
                <Text style={styles.addressText}>
                  {user.city}, {user.state} - {user.pincode}
                </Text>
                <Text style={styles.addressText}>
                  {user.country || "India"}
                </Text>
              </View>
            ) : (
              <Text style={styles.hint}>No address set</Text>
            )}
            <TouchableOpacity
              accessibilityRole="button"
              onPress={() => setEditingAddress(true)}
              style={[styles.editTarget, { alignSelf: "flex-start" }]}
            >
              <Text style={styles.editLink}>Edit Address</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── Logout ─────────────────────────────────────────── */}
      <TouchableOpacity accessibilityRole="button" style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 18,
    paddingBottom: 30,
    backgroundColor: colors.background,
    flexGrow: 1,
    width: "100%",
    maxWidth: 900,
    alignSelf: "center",
  },
  header: {
    alignItems: "center",
    marginBottom: 18,
    paddingHorizontal: 12,
    paddingVertical: 24,
    borderRadius: 22,
    backgroundColor: colors.primary,
  },
  avatar: {
    width: 92,
    height: 92,
    borderRadius: 46,
    marginBottom: 12,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.8)",
  },
  initialCircle: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  initial: {
    color: colors.primaryDark,
    fontSize: 32,
    fontWeight: "700",
  },
  headerName: {
    textAlign: "center",
    fontSize: 22,
    fontWeight: "bold",
    color: colors.surface,
  },
  headerSubtitle: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 13,
    marginTop: 4,
  },
  section: {
    marginBottom: 12,
    backgroundColor: colors.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 8,
    textTransform: "uppercase",
    letterSpacing: 0.8,
    fontWeight: "700",
  },
  displayRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  value: {
    fontSize: 17,
    color: colors.text,
    flex: 1,
  },
  editTarget: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    alignItems: "center",
  },
  editLink: {
    color: colors.primary,
    fontWeight: "600",
    fontSize: 14,
  },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 13,
    borderRadius: 12,
    fontSize: 16,
    backgroundColor: colors.background,
  },
  buttonRow: {
    flexWrap: "wrap",
    flexDirection: "row",
    marginTop: 10,
    gap: 10,
  },
  primaryBtn: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  secondaryBtn: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: colors.muted,
    paddingVertical: 12,
    paddingHorizontal: 18,
    borderRadius: 12,
  },
  btnText: {
    color: "#fff",
    fontWeight: "600",
    fontSize: 14,
  },
  addressFieldContainer: {
    marginBottom: 10,
  },
  addressFieldLabel: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 4,
  },
  addressText: {
    fontSize: 16,
    color: colors.text,
    lineHeight: 22,
  },
  hint: {
    fontSize: 14,
    color: colors.muted,
    fontStyle: "italic",
  },
  logoutBtn: {
    marginTop: 20,
    marginBottom: 40,
    backgroundColor: colors.danger,
    padding: 16,
    borderRadius: 14,
    alignItems: "center",
  },
  logoutText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
});
