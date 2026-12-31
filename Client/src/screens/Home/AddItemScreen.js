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
  Platform,
  KeyboardAvoidingView,
  Switch,
} from "react-native";
import useListingPhotos, { MAX_IMAGES } from "../../utils/useListingPhotos";
import { AuthContext } from "../../context/AuthContext";
import { prepareListing } from "../../utils/listingForm";
import { createListingSubmission } from "../../utils/listingSubmission";
import { randomUUID } from "expo-crypto";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import client from "../../api/client";
import SuccessModal from "../../components/SuccessModal";
import { colors } from "../../theme";

export default function AddItemScreen({ navigation }) {
  const { bottom } = useSafeAreaInsets();
  const { user } = useContext(AuthContext);

  // ─── Form State ──────────────────────────────────────────
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [worth, setWorth] = useState("0");
  const { images, pickImages, removeImage, processing, photoError } =
    useListingPhotos();
  const [houseNumber, setHouseNumber] = useState(user?.houseNumber || "");
  const [building, setBuilding] = useState(user?.building || "");
  const [landmark, setLandmark] = useState(user?.landmark || "");
  const [city, setCity] = useState(user?.city || "");
  const [state, setState] = useState(user?.state || "");
  const [pincode, setPincode] = useState(user?.pincode || "");
  const [phone, setPhone] = useState(user?.phone || "");
  const [isForExchange, setIsForExchange] = useState(true);

  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [successVisible, setSuccessVisible] = useState(false);
  const [submit] = useState(() => createListingSubmission(client, null, randomUUID));
  const [result, setResult] = useState({});

  const handleSubmit = async () => {
    if (processing || loading || successVisible) return;
    const { errors: validationErrors, payload } = prepareListing({
      name, description, worth, images, phone, houseNumber, building, landmark,
      city, state, pincode, isForExchange,
    });
    if (!result.needsCheck) {
      setErrors(validationErrors);
      if (!payload) return;
    }

    setLoading(true);
    const outcome = await submit(result.needsCheck ? undefined : payload);
    if (!outcome) return; // A concurrent tap is handled by the original submission.
    setResult(outcome);
    setSuccessVisible(!!outcome.success);
    setLoading(false);
  };

  const handleSuccessContinue = () => {
    setSuccessVisible(false);
    navigation.getParent()?.navigate("My Items");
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
        accessibilityLabel={label}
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
        placeholderTextColor={colors.muted}
        multiline={options.multiline}
        numberOfLines={options.numberOfLines}
        keyboardType={options.keyboardType || "default"}
        maxLength={options.maxLength}
      />
      {errors[errorKey] && (
        <Text accessibilityRole="alert" style={styles.errorText}>{errors[errorKey]}</Text>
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
        contentContainerStyle={[styles.scrollContent, { paddingBottom: 24 + bottom }]}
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
          {renderInput("Worth (₹)", worth, setWorth, "worth", {
            keyboardType: "decimal-pad",
            placeholder: "e.g. 5000",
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
                  accessibilityRole="button"
                  accessibilityLabel={`Remove photo ${index + 1}`}
                  hitSlop={12}
                  style={styles.removeImageBtn}
                  disabled={loading || processing}
                  onPress={() => removeImage(index)}
                >
                  <Text style={styles.removeImageText}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}

            {images.length < MAX_IMAGES && (
              <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Add Photo"
                style={styles.addImageBtn}
                onPress={pickImages}
                disabled={loading || processing}
              >
                {processing ? (
                  <ActivityIndicator accessibilityLabel="Preparing photos" />
                ) : (
                  <>
                    <Text style={styles.addImageIcon}>+</Text>
                    <Text style={styles.addImageLabel}>Add Photo</Text>
                  </>
                )}
              </TouchableOpacity>
            )}
          </ScrollView>

          {(photoError || (!images.length && errors.images)) && (
            <Text style={styles.errorText}>{photoError || errors.images}</Text>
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

        <View style={styles.section}>
          <View style={styles.exchangeToggle}>
            <View style={styles.exchangeToggleCopy}>
              <Text style={styles.sectionTitle}>Available for exchange</Text>
              <Text style={styles.sectionHint}>
                Turn this off to hide the item from exchange search.
              </Text>
            </View>
            <Switch
              accessibilityLabel="Available for exchange"
              value={isForExchange}
              onValueChange={setIsForExchange}
              trackColor={{ false: colors.border, true: colors.primary }}
              thumbColor={colors.surface}
            />
          </View>
        </View>

        {/* ─── Submit ─────────────────────────────────────── */}
        {!!result.message && (
          <Text accessibilityRole="alert" style={styles.notice}>{result.message}</Text>
        )}
        <TouchableOpacity
          accessibilityRole="button"
          style={[styles.submitBtn, (loading || processing) && styles.submitBtnDisabled]}
          onPress={handleSubmit}
          disabled={loading || processing}
          activeOpacity={0.8}
        >
          {loading ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.submitBtnText}>{result.needsCheck ? "Check My Items" : "List Item"}</Text>
          )}
        </TouchableOpacity>

      </ScrollView>
      <SuccessModal
        visible={successVisible}
        title="Item added!"
        message="Your item is live. Opening your item list..."
        actionLabel="View my items"
        onContinue={handleSuccessContinue}
      />
    </KeyboardAvoidingView>
  );
}

// ─── Styles ──────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    width: "100%",
    maxWidth: 820,
    alignSelf: "center",
  },
  headerSection: {
    backgroundColor: colors.primary,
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
    backgroundColor: colors.surface,
    marginHorizontal: 16,
    marginTop: 16,
    borderRadius: 14,
    padding: 18,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
    marginBottom: 4,
  },
  sectionHint: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 12,
  },
  exchangeToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  exchangeToggleCopy: {
    flex: 1,
  },
  fieldGroup: {
    marginTop: 12,
  },
  label: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    marginBottom: 6,
  },
  required: {
    color: colors.danger,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
    backgroundColor: colors.surface,
  },
  multilineInput: {
    minHeight: 100,
    textAlignVertical: "top",
  },
  inputError: {
    borderColor: colors.danger,
    backgroundColor: "#fff5f5",
  },
  errorText: {
    color: colors.danger,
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
    width: 32,
    height: 32,
    borderRadius: 16,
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
    borderColor: colors.primary,
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.softBlue,
  },
  addImageIcon: {
    fontSize: 28,
    color: colors.primary,
    fontWeight: "300",
  },
  addImageLabel: {
    fontSize: 11,
    color: colors.primary,
    marginTop: 2,
    fontWeight: "600",
  },

  // ── Submit button ──
  notice: { marginHorizontal: 16, marginTop: 12, color: colors.text, fontSize: 15 },
  submitBtn: {
    backgroundColor: colors.primary,
    marginHorizontal: 16,
    marginTop: 24,
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: "center",
    shadowColor: colors.primary,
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
