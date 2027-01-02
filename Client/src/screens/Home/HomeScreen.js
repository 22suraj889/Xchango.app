import React, {
  useState,
  useEffect,
  useContext,
  useCallback,
  useRef,
} from "react";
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
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import client from "../../api/client";
import { readError, READ_TIMEOUT } from "../../utils/network";
import * as Location from "expo-location";
import { AuthContext } from "../../context/AuthContext";
import ImageCarousel from "../../components/ImageCarousel";
import { colors } from "../../theme";

function getProfileLocation(user) {
  const coordinates = user?.location?.coordinates;
  if (!Array.isArray(coordinates) || coordinates.length !== 2) return null;

  const [longitude, latitude] = coordinates.map(Number);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    (latitude === 0 && longitude === 0)
  ) {
    return null;
  }

  return { latitude, longitude };
}

export default function HomeScreen({ navigation }) {
  const { bottom } = useSafeAreaInsets();
  const { user } = useContext(AuthContext);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [pagination, setPagination] = useState({ page: 1, hasMore: false });
  // Undefined while resolving, null when the feed must run without location.
  const [location, setLocation] = useState(undefined);
  const [modalVisible, setModalVisible] = useState(false);
  const [distance, setDistance] = useState("50"); // Default 50km
  const [draft, setDraft] = useState("");
  const [filterError, setFilterError] = useState("");
  const [locationWarning, setLocationWarning] = useState("");
  const latestRequest = useRef(0);
  const [error, setError] = useState(null);
  const inFlight = useRef(null);

  // Resolve location only. The focus effect owns the initial request too.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const profileLocation = getProfileLocation(user);
      if (profileLocation) {
        setLocation(profileLocation);
        return;
      }

      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== "granted") {
          // Still fetch items without location filter
          if (!cancelled) {
            setLocationWarning("Location permission denied — showing all items");
            setLocation(null);
          }
          return;
        }
        const loc = await Location.getCurrentPositionAsync({});
        if (!cancelled) {
          setLocation(loc.coords);
        }
      } catch (err) {
        console.log("Location error");
        if (!cancelled) {
          setLocationWarning("Location unavailable — showing all items");
          setLocation(null);
        }
      }
    })();
    return () => { cancelled = true; };
  }, []);

  // ─── Fetch Items (exclude current user's) ──────────────────
  const fetchItems = useCallback(
    async (coords, page = 1, append = false) => {
      // FlatList may reach the end while a tap is still being processed.
      if (inFlight.current && (append || inFlight.current === page)) return;
      inFlight.current = page;
      const request = ++latestRequest.current;
      setError(null);
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      try {
        const params = new URLSearchParams();
        params.append("page", page);
        params.append("limit", "20");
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
        const { data } = await client.get(`/items${qs ? `?${qs}` : ""}`, { timeout: READ_TIMEOUT });
        if (request !== latestRequest.current) return;
        const fetchedItems = data.items || [];
        setItems((currentItems) => {
          if (!append) return fetchedItems;

          const existingIds = new Set(currentItems.map((item) => item._id));
          return [
            ...currentItems,
            ...fetchedItems.filter((item) => !existingIds.has(item._id)),
          ];
        });
        setPagination(data.pagination || { page, hasMore: false });
      } catch (err) {
        if (request === latestRequest.current) {
          setError({ message: readError(err, "Couldn’t load items."), page });
        }
      } finally {
        if (request === latestRequest.current) {
          inFlight.current = null;
          setLoadingMore(false);
          setLoading(false);
        }
      }
    },
    [distance, user?._id]
  );

  const loadMoreItems = useCallback(() => {
    if (loading || loadingMore || error || !pagination.hasMore) return;
    fetchItems(location, pagination.page + 1, true);
  }, [fetchItems, loading, loadingMore, error, location, pagination.hasMore, pagination.page]);

  const handleRefresh = () => fetchItems(location);
  const retryPage = () => fetchItems(location, error.page, error.page > 1);

  const handleApplyFilter = () => {
    if (!/^\d+(\.\d+)?$/.test(draft.trim()) || !Number.isFinite(Number(draft)) || Number(draft) <= 0) {
      setFilterError("Enter a distance greater than zero.");
      return;
    }
    // Never present the old search as results for a new distance.
    if (draft.trim() !== distance) {
      latestRequest.current++;
      inFlight.current = null;
      setLoadingMore(false);
      setItems([]);
      setError(null);
      setPagination({ page: 1, hasMore: false });
      setLoading(true);
      setDistance(draft.trim());
    }
    setModalVisible(false);
  };

  useFocusEffect(
    useCallback(() => {
      if (location !== undefined) {
        fetchItems(location);
      }
    }, [fetchItems, location])
  );

  // ─── Render Item Card ──────────────────────────────────────
  const renderItem = ({ item }) => {
    const distanceText = Number.isFinite(item.distanceKm)
      ? item.distanceKm < 1 ? "Less than 1 km away" : `About ${item.distanceKm} km away`
      : null;

    return (
      <TouchableOpacity
        accessibilityRole="button"
        style={styles.card}
        activeOpacity={0.9}
        onPress={() => navigation.navigate("ItemDetails", { itemId: item._id })}
      >
        <ImageCarousel
          images={item.images || []}
          height={220}
          showControls={false}
        />
        <View style={styles.info}>
          <View style={styles.infoRow}>
            <Text style={styles.name} numberOfLines={1}>{item.name}</Text>
            <Text style={styles.price}>₹{item.worth ?? 0}</Text>
          </View>
          {item.status === "PENDING" && (
            <View style={styles.requestStatusBadge}>
              <Text style={styles.requestStatusText}>EXCHANGE REQUESTED</Text>
            </View>
          )}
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
        <View>
          <Text style={styles.headerTitle}>Xchango</Text>
          <Text style={styles.headerSubtitle}>Find your next great swap</Text>
        </View>
        <View style={styles.headerActions}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.addItemBtn}
            onPress={() => navigation.navigate("AddItem")}
          >
            <Text style={styles.addItemBtnText}>+ Add Item</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.filterButton}
            disabled={!location}
            onPress={() => {
              setDraft(distance);
              setFilterError("");
              setModalVisible(true);
            }}
          >
            <Text style={styles.filterBtn}>{location ? `Filter (${distance}km)` : "All distances"}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {(error || locationWarning) ? (
        <View style={styles.errorBanner}>
          <Text accessibilityRole="alert" style={styles.errorText}>{error?.message || locationWarning}</Text>
          {error && (
            <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={retryPage}>
              <Text style={styles.filterBtn}>Retry</Text>
            </TouchableOpacity>
          )}
        </View>
      ) : null}

      {loading && !items.length ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Finding items near you...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={[items.length === 0 ? styles.emptyList : styles.list, { paddingBottom: 14 + bottom }]}
          refreshing={loading}
          onRefresh={handleRefresh}
          onEndReached={loadMoreItems}
          onEndReachedThreshold={0.5}
          ListEmptyComponent={error ? null : renderEmpty}
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator
                style={styles.loadingMore}
                color={colors.primary}
              />
            ) : pagination.hasMore && !error && !loading ? (
              <TouchableOpacity accessibilityRole="button" style={styles.retry} onPress={loadMoreItems}>
                <Text style={styles.filterBtn}>Load more</Text>
              </TouchableOpacity>
            ) : null
          }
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
              keyboardType="decimal-pad"
              accessibilityLabel="Distance in kilometers"
              value={draft}
              onChangeText={value => {
                setDraft(value);
                setFilterError("");
              }}
            />
            {filterError ? <Text accessibilityRole="alert" style={styles.errorText}>{filterError}</Text> : null}
            <View style={styles.modalButtons}>
              <TouchableOpacity
                accessibilityRole="button"
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setModalVisible(false)}
              >
                <Text style={styles.modalBtnCancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                accessibilityRole="button"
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
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    rowGap: 10,
    paddingHorizontal: 16,
    paddingVertical: 13,
    backgroundColor: colors.surface,
    elevation: 1,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: "800",
    color: colors.text,
  },
  headerSubtitle: {
    color: colors.muted,
    fontSize: 12,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  filterBtn: {
    color: colors.primary,
    fontWeight: "600",
    fontSize: 13,
  },
  filterButton: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: colors.softBlue,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
  },
  addItemBtn: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
  },
  addItemBtnText: {
    color: colors.surface,
    fontWeight: "700",
    fontSize: 14,
  },
  retry: { minHeight: 48, justifyContent: "center", alignItems: "center" },
  errorBanner: {
    backgroundColor: "#FFF7E8",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F8E5BE",
  },
  errorText: {
    color: colors.warning,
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
    color: colors.muted,
    fontSize: 15,
  },
  list: {
    padding: 14,
    width: "100%",
    maxWidth: 960,
    alignSelf: "center",
  },
  emptyList: {
    flexGrow: 1,
  },
  loadingMore: {
    paddingVertical: 16,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    marginBottom: 14,
    overflow: "hidden",
    elevation: 3,
    shadowColor: colors.text,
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
    color: colors.text,
    flex: 1,
    marginRight: 8,
  },
  price: {
    fontSize: 16,
    color: colors.success,
    fontWeight: "700",
  },
  requestStatusBadge: {
    alignSelf: "flex-start",
    backgroundColor: "#FFF4D6",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 10,
    marginBottom: 4,
  },
  requestStatusText: {
    color: colors.warning,
    fontSize: 10,
    fontWeight: "700",
  },
  address: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 4,
  },
  distanceBadge: {
    marginTop: 4,
    alignSelf: "flex-start",
    backgroundColor: colors.softBlue,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  distanceText: {
    fontSize: 12,
    color: colors.primary,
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
    color: colors.text,
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 14,
    color: colors.muted,
    textAlign: "center",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.4)",
    justifyContent: "center",
    alignItems: "center",
  },
  modalView: {
    width: "92%",
    maxWidth: 360,
    backgroundColor: colors.surface,
    borderRadius: 22,
    padding: 24,
    alignItems: "center",
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 18,
    marginBottom: 16,
    fontWeight: "700",
    color: colors.text,
  },
  input: {
    minHeight: 48,
    borderColor: colors.border,
    borderWidth: 1,
    width: "100%",
    marginBottom: 20,
    paddingHorizontal: 14,
    borderRadius: 10,
    fontSize: 16,
    backgroundColor: colors.background,
  },
  modalButtons: {
    flexDirection: "row",
    gap: 12,
  },
  modalBtn: {
    minHeight: 48,
    justifyContent: "center",
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
  },
  modalBtnCancel: {
    backgroundColor: colors.background,
  },
  modalBtnCancelText: {
    color: colors.muted,
    fontWeight: "600",
  },
  modalBtnApply: {
    backgroundColor: colors.primary,
  },
  modalBtnApplyText: {
    color: colors.surface,
    fontWeight: "700",
  },
});
