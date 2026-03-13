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

export default function CompleteProfileScreen() {
  const { completeProfile } = useContext(AuthContext);

  const [formData, setFormData] = useState({
    houseNumber: "",
    building: "",
    landmark: "",
    city: "",
    state: "",
    pincode: "",
    country: "India",
  });
  const [loading, setLoading] = useState(false);

  const handleChange = (key, value) => {
    setFormData({ ...formData, [key]: value });
  };

  const handleSubmit = async () => {
    const { houseNumber, building, city, state, pincode } = formData;

    if (!houseNumber || !building || !city || !state || !pincode) {
      Alert.alert("Error", "Please fill in all required address fields");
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
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>Complete Your Profile</Text>
      <Text style={styles.subtitle}>
        Please add your address to start using Xchango
      </Text>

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

      <TouchableOpacity
        style={[styles.button, loading && styles.disabledButton]}
        onPress={handleSubmit}
        disabled={loading}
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
    padding: 20,
    paddingTop: 60,
    backgroundColor: "#fff",
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 10,
    color: "#333",
  },
  subtitle: {
    fontSize: 16,
    textAlign: "center",
    marginBottom: 30,
    color: "#666",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    padding: 14,
    borderRadius: 8,
    marginBottom: 12,
    fontSize: 15,
  },
  button: {
    backgroundColor: "#007AFF",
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
});
