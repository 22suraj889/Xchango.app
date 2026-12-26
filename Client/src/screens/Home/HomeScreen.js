import React, { useState, useEffect, useContext, useCallback } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Modal,
  TextInput,
} from "react-native";
import client from "../../api/client";
import * as Location from "expo-location";
import { AuthContext } from "../../context/AuthContext";
import ImageCarousel from "../../components/ImageCarousel";

// ─── Haversine distance (km) ───────────────────────────────
function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (v) => (v * Math.PI) / 180;
  const R = 6371; // Earth radius km
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function HomeScreen({ navigation }) {
  const { user } = useContext(AuthContext);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [location, setLocation] = useState(null);
  const [modalVisible, setModalVisible] = useState(false);
  const [distance, setDistance] = useState("50"); // Default 50km
  const [error, setError] = useState(null);

  // ─── Initial fetch ─────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          // Still fetch items without location filter
          if (!cancelled) {
            setError("Location permission denied — showing all items");
            await fetchItems(null);
          }
          return;
        }
        const loc = await Location.getCurrentPositionAsync({});
        if (!cancelled) {
          setLocation(loc.coords);
          await fetchItems(loc.coords);
        }
      } catch (err) {
        console.log("Location error:", err);
        if (!cancelled) await fetchItems(null);
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ─── Fetch Items (exclude current user's) ──────────────────
  const fetchItems = useCallback(
    async (coords) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (coords) {
          params.append("lat", coords.latitude);
          params.append("lng", coords.longitude);
          params.append("maxDistance", distance);
        }
        // Exclude current user's items
        if (user?._id) {
          params.append("excludeOwner", user._id);
        }
        const qs = params.toString();
        const { data } = await client.get(`/items${qs ? `?${qs}` : ""}`);
        setItems(data.items || []);
      } catch (err) {
        console.log("Error fetching items:", err);
        setError("Failed to load items");
      } finally {
        setLoading(false);
      }
    },
    [distance, user?._id]
  );

  const handleRefresh = () => fetchItems(location);

  const handleApplyFilter = () => {
    setModalVisible(false);
    fetchItems(location);
  };

  // ─── Render Item Card ──────────────────────────────────────
  const renderItem = ({ item }) => {
    // Calculate distance if we have user location and item has valid coords
    let distanceText = null;
    const itemCoords = item.location?.coordinates;
    if (
      location &&
      itemCoords &&
      itemCoords.length === 2 &&
      (itemCoords[0] !== 0 || itemCoords[1] !== 0)
    ) {
      const km = haversineKm(
        location.latitude,
        location.longitude,
        itemCoords[1], // lat
        itemCoords[0]  // lng
      );
      distanceText = km < 1 ? `${Math.round(km * 1000)}m away` : `${km.toFixed(1)} km away`;
    }

    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.9}
        onPress={() => navigation.navigate("ItemDetails", { itemId: item._id })}
      >
        <ImageCarousel images={item.images || []} height={220} />
        <View style={styles.info}>
          <View style={styles.infoRow}>
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            {item.worth > 0 && <Text style={styles.price}>₹{item.worth}</Text>}
          </View>
          <Text style={styles.address} numberOfLines={1}>
            {item.address || `${item.city}, ${item.state}`}
          </Text>
          {distanceText && (
            <View style={styles.distanceBadge}>
              <Text style={styles.distanceText}>📍 {distanceText}</Text>
            </View>
          )}
        </View>
      </TouchableOpacity>
    );
  };

  // ─── Empty state ───────────────────────────────────────────
  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>🔍</Text>
      <Text style={styles.emptyTitle}>No items found</Text>
      <Text style={styles.emptySubtitle}>
        Try increasing the distance filter or check back later
      </Text>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Xchango</Text>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <TouchableOpacity
            style={styles.addItemBtn}
            onPress={() => navigation.navigate("AddItem")}
          >
            <Text style={styles.addItemBtnText}>+ Add Item</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setModalVisible(true)}>
            <Text style={styles.filterBtn}>Filter ({distance}km)</Text>
          </TouchableOpacity>
        </View>
      </View>

      {error && (
        <View style={styles.errorBanner}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      )}

      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color="#007AFF" />
          <Text style={styles.loadingText}>Finding items near you...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={items.length === 0 ? styles.emptyList : styles.list}
          refreshing={loading}
          onRefresh={handleRefresh}
          ListEmptyComponent={renderEmpty}
        />
      )}

      <Modal
        animationType="slide"
        transparent={true}
        visible={modalVisible}
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalView}>
            <Text style={styles.modalTitle}>Set Distance (km)</Text>
            <TextInput
              style={styles.input}
              keyboardType="number-pad"
              value={distance}
              onChangeText={setDistance}
            />
            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnApply]}
                onPress={handleApplyFilter}
              >
                <Text style={styles.modalBtnApplyText}>Apply</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#f0f2f5",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 15,
    backgroundColor: "#fff",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
  },
  headerTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: "#1a1a1a",
  },
  filterBtn: {
    color: "#007AFF",
    fontWeight: "600",
    fontSize: 14,
  },
  addItemBtn: {
    backgroundColor: "#007AFF",
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 8,
  },
  addItemBtnText: {
    color: "#fff",
    fontWeight: "700",
    fontSize: 14,
  },
  errorBanner: {
    backgroundColor: "#FFF3CD",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#FFE69C",
  },
  errorText: {
    color: "#856404",
    fontSize: 13,
    textAlign: "center",
  },
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 12,
    color: "#888",
    fontSize: 15,
  },
  list: {
    padding: 10,
  },
  emptyList: {
    flex: 1,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    marginBottom: 14,
    overflow: "hidden",
    elevation: 3,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  },

  info: {
    padding: 12,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  name: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1a1a1a",
    flex: 1,
    marginRight: 8,
  },
  price: {
    fontSize: 16,
    color: "#28a745",
    fontWeight: "700",
  },
  address: {
    fontSize: 13,
    color: "#777",
    marginBottom: 4,
  },
  distanceBadge: {
    marginTop: 4,
    alignSelf: "flex-start",
    backgroundColor: "#EBF5FF",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  distanceText: {
    fontSize: 12,
    color: "#007AFF",
    fontWeight: "600",
  },
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 40,
  },
  emptyIcon: {
    fontSize: 48,
    marginBottom: 12,
  },
  emptyTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#333",
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: "#888",
    textAlign: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalView: {
    width: 300,
    backgroundColor: "white",
    borderRadius: 16,
    padding: 24,
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 18,
    marginBottom: 16,
    fontWeight: "700",
    color: "#1a1a1a",
  },
  input: {
    height: 44,
    borderColor: "#ddd",
    borderWidth: 1,
    width: "100%",
    marginBottom: 20,
    paddingHorizontal: 14,
    borderRadius: 10,
    fontSize: 16,
    backgroundColor: "#fafafa",
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
  },
  modalBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  modalBtnCancel: {
    backgroundColor: "#f0f0f0",
  },
  modalBtnCancelText: {
    color: "#666",
    fontWeight: "600",
  },
  modalBtnApply: {
    backgroundColor: "#007AFF",
  },
  modalBtnApplyText: {
    color: "#fff",
    fontWeight: "700",
  },
});
