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
    <ScrollView contentContainerStyle={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Image
          source={{
            uri: user?.profilePicture || "https://via.placeholder.com/150",
          }}
          style={styles.avatar}
        />
        <Text style={styles.headerName}>{user?.username}</Text>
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
              placeholder="Enter new username"
            />
            <View style={styles.buttonRow}>
              <TouchableOpacity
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
            <TouchableOpacity onPress={() => setEditingUsername(true)}>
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
              placeholder="Enter new email"
              keyboardType="email-address"
              autoCapitalize="none"
              editable={!emailOtpSent}
            />
            {!emailOtpSent ? (
              <View style={styles.buttonRow}>
                <TouchableOpacity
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
                  placeholder="Enter OTP"
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <View style={styles.buttonRow}>
                  <TouchableOpacity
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
            <TouchableOpacity onPress={() => setEditingEmail(true)}>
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
              placeholder="Enter new phone number"
              keyboardType="phone-pad"
              editable={!phoneOtpSent}
            />
            {!phoneOtpSent ? (
              <View style={styles.buttonRow}>
                <TouchableOpacity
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
                  placeholder="Enter OTP"
                  keyboardType="number-pad"
                  maxLength={6}
                />
                <View style={styles.buttonRow}>
                  <TouchableOpacity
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
            <TouchableOpacity onPress={() => setEditingPhone(true)}>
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
                  placeholder={field.label}
                  keyboardType={field.keyboard || "default"}
                />
              </View>
            ))}
            <View style={styles.buttonRow}>
              <TouchableOpacity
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
              onPress={() => setEditingAddress(true)}
              style={{ marginTop: 5 }}
            >
              <Text style={styles.editLink}>Edit Address</Text>
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* ── Logout ─────────────────────────────────────────── */}
      <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
        <Text style={styles.logoutText}>Logout</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 20,
    backgroundColor: "#fff",
    flexGrow: 1,
  },
  header: {
    alignItems: "center",
    marginBottom: 30,
  },
  avatar: {
    width: 100,
    height: 100,
    borderRadius: 50,
    marginBottom: 10,
  },
  headerName: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#333",
  },
  section: {
    marginBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: "#f0f0f0",
    paddingBottom: 15,
  },
  label: {
    fontSize: 13,
    color: "#888",
    marginBottom: 5,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  displayRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
  },
  value: {
    fontSize: 17,
    color: "#333",
    flex: 1,
  },
  editLink: {
    color: "#007AFF",
    fontWeight: "600",
    fontSize: 14,
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    padding: 12,
    borderRadius: 8,
    fontSize: 16,
    backgroundColor: "#fafafa",
  },
  buttonRow: {
    flexDirection: "row",
    marginTop: 10,
    gap: 10,
  },
  primaryBtn: {
    backgroundColor: "#007AFF",
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
  },
  secondaryBtn: {
    backgroundColor: "#888",
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 8,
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
    color: "#666",
    marginBottom: 4,
  },
  addressText: {
    fontSize: 16,
    color: "#333",
    lineHeight: 22,
  },
  hint: {
    fontSize: 14,
    color: "#888",
    fontStyle: "italic",
  },
  logoutBtn: {
    marginTop: 20,
    marginBottom: 40,
    backgroundColor: "#ff3b30",
    padding: 15,
    borderRadius: 8,
    alignItems: "center",
  },
  logoutText: {
    color: "#fff",
    fontSize: 16,
    fontWeight: "bold",
  },
});
