import React, { useState, useContext } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import { AuthContext } from "../../context/AuthContext";
import client from "../../api/client";

const MAX_IMAGES = 5;

export default function AddItemScreen({ navigation }) {
  const { user } = useContext(AuthContext);

  // ─── Form State ──────────────────────────────────────────
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [images, setImages] = useState([]); // Array of base64 data URIs
  const [houseNumber, setHouseNumber] = useState(user?.houseNumber || "");
  const [building, setBuilding] = useState(user?.building || "");
  const [landmark, setLandmark] = useState(user?.landmark || "");
  const [city, setCity] = useState(user?.city || "");
  const [state, setState] = useState(user?.state || "");
  const [pincode, setPincode] = useState(user?.pincode || "");
  const [phone, setPhone] = useState(user?.phone || "");

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);

  // ─── Image Picker ────────────────────────────────────────
  const pickImages = async () => {
    if (images.length >= MAX_IMAGES) {
      Alert.alert("Limit Reached", `You can add up to ${MAX_IMAGES} photos.`);
      return;
    }

    try {
      const { status } =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== "granted") {
        Alert.alert(
          "Permission Needed",
          "Please grant camera roll access to add photos."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: MAX_IMAGES - images.length,
        quality: 0.7,
        base64: true,
      });

      if (!result.canceled && result.assets) {
        const newImages = result.assets.map(
          (asset) => `data:image/jpeg;base64,${asset.base64}`
        );
        setImages((prev) => [...prev, ...newImages].slice(0, MAX_IMAGES));
      }
    } catch (error) {
      console.log("Image picker error:", error);
      Alert.alert("Error", "Failed to pick images.");
    }
  };

  const removeImage = (index) => {
    setImages((prev) => prev.filter((_, i) => i !== index));
  };

  // ─── Validation ──────────────────────────────────────────
  const validate = () => {
    const newErrors = {};
    if (!name.trim()) newErrors.name = "Item name is required";
    if (images.length === 0) newErrors.images = "At least one photo is required";
    if (!city.trim()) newErrors.city = "City is required";
    if (!state.trim()) newErrors.state = "State is required";
    if (!pincode.trim()) newErrors.pincode = "Pincode is required";
    if (!phone.trim()) newErrors.phone = "Phone number is required";
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // ─── Submit ──────────────────────────────────────────────
  const handleSubmit = async () => {
    if (!validate()) return;

    setLoading(true);
    try {
      const payload = {
        name: name.trim(),
        description: description.trim(),
        images,
        phone: phone.trim(),
        houseNumber: houseNumber.trim(),
        building: building.trim(),
        landmark: landmark.trim(),
        city: city.trim(),
        state: state.trim(),
        pincode: pincode.trim(),
      };

      const { data } = await client.post("/items", payload);

      if (data.success) {
        Alert.alert("Success", "Your item has been listed!", [
          { text: "OK", onPress: () => navigation.navigate("Feed") },
        ]);
      }
    } catch (error) {
      const msg =
        error.response?.data?.error || "Failed to add item. Please try again.";
      Alert.alert("Error", msg);
    } finally {
      setLoading(false);
    }
  };

  // ─── Render Helpers ──────────────────────────────────────
  const renderInput = (
    label,
    value,
    onChangeText,
    errorKey,
    options = {}
  ) => (
    <View style={styles.fieldGroup}>
      <Text style={styles.label}>
        {label}
        {options.required !== false && <Text style={styles.required}> *</Text>}
      </Text>
      <TextInput
        style={[
          styles.input,
          options.multiline && styles.multilineInput,
          errors[errorKey] && styles.inputError,
        ]}
        value={value}
        onChangeText={(text) => {
          onChangeText(text);
          if (errors[errorKey]) {
            setErrors((prev) => {
              const copy = { ...prev };
              delete copy[errorKey];
              return copy;
            });
          }
        }}
        placeholder={options.placeholder || `Enter ${label.toLowerCase()}`}
        placeholderTextColor="#999"
        multiline={options.multiline}
        numberOfLines={options.numberOfLines}
        keyboardType={options.keyboardType || "default"}
        maxLength={options.maxLength}
      />
      {errors[errorKey] && (
        <Text style={styles.errorText}>{errors[errorKey]}</Text>
      )}
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.container}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
      >
        {/* ─── Header ─────────────────────────────────────── */}
        <View style={styles.headerSection}>
          <Text style={styles.headerTitle}>List Your Item</Text>
          <Text style={styles.headerSubtitle}>
            Share your item with the Xchango community
          </Text>
        </View>

        {/* ─── Item Details ───────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📦 Item Details</Text>
          {renderInput("Item Name", name, setName, "name", {
            placeholder: "e.g. Vintage Guitar, Study Desk",
            maxLength: 100,
          })}
          {renderInput("Description", description, setDescription, "description", {
            required: false,
            multiline: true,
            numberOfLines: 4,
            placeholder: "Describe your item — condition, features, etc.",
            maxLength: 2000,
          })}
        </View>

        {/* ─── Photos ─────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📸 Photos</Text>
          <Text style={styles.sectionHint}>
            Add up to {MAX_IMAGES} photos of your item
          </Text>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.imageStrip}
            contentContainerStyle={styles.imageStripContent}
          >
            {images.map((uri, index) => (
              <View key={index} style={styles.imagePreviewContainer}>
                <Image source={{ uri }} style={styles.imagePreview} />
                <TouchableOpacity
                  style={styles.removeImageBtn}
                  onPress={() => removeImage(index)}
                >
                  <Text style={styles.removeImageText}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}

            {images.length < MAX_IMAGES && (
              <TouchableOpacity
                style={styles.addImageBtn}
                onPress={pickImages}
              >
                <Text style={styles.addImageIcon}>+</Text>
                <Text style={styles.addImageLabel}>Add Photo</Text>
              </TouchableOpacity>
            )}
          </ScrollView>

          {errors.images && (
            <Text style={styles.errorText}>{errors.images}</Text>
          )}
        </View>

        {/* ─── Address ────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📍 Pickup Address</Text>
          {user?.houseNumber && (
            <Text style={styles.sectionHint}>
              Auto-filled from your profile — feel free to edit
            </Text>
          )}

          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 8 }}>
              {renderInput("House No.", houseNumber, setHouseNumber, "houseNumber", {
                required: false,
                placeholder: "e.g. 42A",
              })}
            </View>
            <View style={{ flex: 2 }}>
              {renderInput("Building", building, setBuilding, "building", {
                required: false,
                placeholder: "e.g. Sunrise Apartments",
              })}
            </View>
          </View>

          {renderInput("Landmark", landmark, setLandmark, "landmark", {
            required: false,
            placeholder: "e.g. Near City Mall",
          })}

          <View style={styles.row}>
            <View style={{ flex: 1, marginRight: 8 }}>
              {renderInput("City", city, setCity, "city", {
                placeholder: "City",
              })}
            </View>
            <View style={{ flex: 1 }}>
              {renderInput("State", state, setState, "state", {
                placeholder: "State",
              })}
            </View>
          </View>

          {renderInput("Pincode", pincode, setPincode, "pincode", {
            placeholder: "e.g. 400001",
            keyboardType: "number-pad",
            maxLength: 6,
          })}
        </View>

        {/* ─── Phone ──────────────────────────────────────── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📞 Contact</Text>
          {renderInput("Phone Number", phone, setPhone, "phone", {
            placeholder: "e.g. 9876543210",
            keyboardType: "phone-pad",
            maxLength: 15,
          })}
        </View>

        {/* ─── Submit ─────────────────────────────────────── */}
        <TouchableOpacity
          style={[styles.submitBtn, loading && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={loading}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitBtnText}>List Item</Text>
          )}
        </TouchableOpacity>

        <View style={{ height: 40 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Styles ──────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0f2f5",
  },
  scrollContent: {
    paddingBottom: 30,
  },
  headerSection: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 20,
    paddingVertical: 28,
    paddingTop: 20,
  },
  headerTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#fff",
    marginBottom: 4,
  },
  headerSubtitle: {
    fontSize: 14,
    color: "rgba(255,255,255,0.8)",
  },
  section: {
    backgroundColor: "#fff",
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 14,
    padding: 18,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1a1a1a",
    marginBottom: 4,
  },
  sectionHint: {
    fontSize: 13,
    color: "#888",
    marginBottom: 12,
  },
  fieldGroup: {
    marginTop: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: "#333",
    marginBottom: 6,
  },
  required: {
    color: "#FF3B30",
  },
  input: {
    borderWidth: 1,
    borderColor: "#ddd",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: "#222",
    backgroundColor: "#fafafa",
  },
  multilineInput: {
    minHeight: 100,
    textAlignVertical: "top",
  },
  inputError: {
    borderColor: "#FF3B30",
    backgroundColor: "#fff5f5",
  },
  errorText: {
    color: "#FF3B30",
    fontSize: 12,
    marginTop: 4,
    marginLeft: 2,
  },
  row: {
    flexDirection: "row",
  },

  // ── Image picker styles ──
  imageStrip: {
    marginTop: 10,
  },
  imageStripContent: {
    gap: 10,
  },
  imagePreviewContainer: {
    position: "relative",
    width: 100,
    height: 100,
    borderRadius: 10,
    overflow: "hidden",
  },
  imagePreview: {
    width: "100%",
    height: "100%",
    borderRadius: 10,
  },
  removeImageBtn: {
    position: "absolute",
    top: 4,
    right: 4,
    backgroundColor: "rgba(0,0,0,0.6)",
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  removeImageText: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "bold",
  },
  addImageBtn: {
    width: 100,
    height: 100,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: "#007AFF",
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#f0f7ff",
  },
  addImageIcon: {
    fontSize: 28,
    color: "#007AFF",
    fontWeight: "300",
  },
  addImageLabel: {
    fontSize: 11,
    color: "#007AFF",
    marginTop: 2,
    fontWeight: "600",
  },

  // ── Submit button ──
  submitBtn: {
    backgroundColor: "#007AFF",
    marginHorizontal: 16,
    marginTop: 24,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    shadowColor: "#007AFF",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  submitBtnDisabled: {
    opacity: 0.7,
  },
  submitBtnText: {
    color: "#fff",
    fontSize: 17,
    fontWeight: "700",
  },
});
