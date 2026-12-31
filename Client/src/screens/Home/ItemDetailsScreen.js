import React, { useState, useEffect, useContext, useRef } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Modal,
  FlatList,
  TouchableOpacity,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import client from "../../api/client";
import { readError, writeError, isUnconfirmed, READ_TIMEOUT, WRITE_TIMEOUT } from "../../utils/network";
import { AuthContext } from "../../context/AuthContext";
import ImageCarousel from "../../components/ImageCarousel";
import { colors } from "../../theme";

export default function ItemDetailsScreen({ route, navigation }) {
  const { bottom } = useSafeAreaInsets();
  const { itemId } = route.params;
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [offersLoading, setOffersLoading] = useState(true);
  const [offerError, setOfferError] = useState(null);
  const [detailError, setDetailError] = useState(null);
  const [requestError, setRequestError] = useState(null);
  const submitting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [myItems, setMyItems] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const { user } = useContext(AuthContext);

  useEffect(() => {
    fetchItemDetails();
    fetchMyItems();
  }, []);

  const fetchItemDetails = async () => {
    setLoading(true);
    setDetailError(null);
    try {
      const { data } = await client.get(`/items/${itemId}`, { timeout: READ_TIMEOUT });
      setItem(data.item);
    } catch (error) {
      setDetailError(readError(error, "This item couldn’t be loaded."));
    } finally {
      setLoading(false);
    }
  };

  const fetchMyItems = async () => {
    setOffersLoading(true);
    setOfferError(null);
    try {
      const { data } = await client.get("/items/mine", { timeout: READ_TIMEOUT });
      setMyItems(data.items || []);
    } catch (error) {
      setOfferError(readError(error, "Couldn’t load your items."));
    } finally {
      setOffersLoading(false);
    }
  };

  const handleExchangeRequest = async (offeredItemId) => {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    try {
      const { data } = await client.post("/exchanges/request", {
        requestedItemId: item._id,
        offeredItemId,
      }, { timeout: WRITE_TIMEOUT });
      if (data.success) {
        Alert.alert("Success", "Exchange request sent!");
        setItem((currentItem) => ({ ...currentItem, status: "PENDING" }));
        setModalVisible(false);
      }
    } catch (error) {
      const message = writeError(error, "Exchanges", "Failed to send request");
      if (isUnconfirmed(error)) {
        setRequestError(message);
        setModalVisible(false);
      } else {
        Alert.alert("Error", message);
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  };

  if (loading) return <ActivityIndicator style={{ flex: 1 }} />;

  if (!item?.owner) {
    return (
      <View style={styles.fallback}>
        <Text accessibilityRole="alert" style={styles.sectionTitle}>{detailError || "This item couldn’t be loaded."}</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.cancelButton} onPress={fetchItemDetails}>
          <Text style={styles.cancelButtonText}>Retry</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const exchangeUnavailable =
    item.status !== "AVAILABLE" || item.isForExchange === false;
  const availableItems = myItems.filter(
    (myItem) =>
      myItem.status === "AVAILABLE" && myItem.isForExchange !== false
  );

  return (
    <ScrollView style={styles.container} contentContainerStyle={{ paddingBottom: bottom }}>
      {/* ─── Image Carousel ─────────────────────────────────── */}
      <ImageCarousel images={item.images || []} height={320} />

      <View style={styles.info}>
        <View style={styles.titleRow}>
          <View style={styles.titleColumn}>
            <Text style={styles.eyebrow}>
              {item.status === "PENDING"
                ? "EXCHANGE REQUESTED"
                : exchangeUnavailable
                  ? "NOT AVAILABLE TO EXCHANGE"
                  : "AVAILABLE TO EXCHANGE"}
            </Text>
            <Text style={styles.title}>{item.name}</Text>
            <Text style={styles.owner}>Listed by {item.owner.username}</Text>
          </View>
          <View style={styles.priceBadge}>
            <Text style={styles.priceLabel}>Worth</Text>
            <Text style={styles.price}>₹{item.worth ?? 0}</Text>
          </View>
        </View>

        <View style={styles.detailSection}>
          <Text style={styles.sectionTitle}>About this item</Text>
          <Text style={styles.description}>{item.description || "No description provided."}</Text>
        </View>
        <View style={styles.locationCard}>
          <Text style={styles.locationIcon}>⌖</Text>
          <View style={styles.locationText}>
            <Text style={styles.sectionTitle}>Pickup location</Text>
            <Text style={styles.address}>{item.address || "Location not available"}</Text>
          </View>
        </View>

        {requestError && (
          <View style={{ gap: 12 }}>
            <Text accessibilityRole="alert" style={styles.sectionTitle}>{requestError}</Text>
            <TouchableOpacity
              accessibilityRole="button"
              style={styles.requestButton}
              onPress={() => navigation.getParent().navigate("Exchanges")}
            >
              <Text style={styles.requestButtonText}>Check Exchanges</Text>
            </TouchableOpacity>
          </View>
        )}
        {!requestError && user._id !== item.owner._id && (
          <TouchableOpacity
            style={[
              styles.requestButton,
              exchangeUnavailable && styles.requestButtonDisabled,
            ]}
            onPress={() => setModalVisible(true)}
            disabled={exchangeUnavailable}
            accessibilityRole="button"
            accessibilityState={{ disabled: exchangeUnavailable }}
            activeOpacity={0.85}
          >
            <Text style={styles.requestButtonText}>
              {item.status === "PENDING"
                ? "Exchange request pending"
                : exchangeUnavailable
                  ? "Item unavailable"
                  : "Request exchange"}
            </Text>
            {!exchangeUnavailable && (
              <Text style={styles.requestButtonArrow}>→</Text>
            )}
          </TouchableOpacity>
        )}
      </View>

      <Modal
        visible={modalVisible}
        animationType="slide"
        onRequestClose={() => !busy && setModalVisible(false)}
      >
        <View style={[styles.modalContainer, { paddingBottom: bottom + 20 }]}>
          <Text style={styles.modalEyebrow}>MAKE AN OFFER</Text>
          <Text style={styles.modalTitle}>Choose an item to trade</Text>
          {offersLoading ? (
            <ActivityIndicator accessibilityLabel="Loading your items" color={colors.primary} />
          ) : offerError ? (
            <View style={styles.fallback}>
              <Text accessibilityRole="alert" style={styles.sectionTitle}>{offerError}</Text>
              <TouchableOpacity accessibilityRole="button" style={styles.cancelButton} onPress={fetchMyItems}>
                <Text style={styles.cancelButtonText}>Retry</Text>
              </TouchableOpacity>
            </View>
          ) : availableItems.length === 0 ? (
            <Text style={styles.emptyOffer}>
              You have no available items to trade. Add an item or wait for a pending exchange.
            </Text>
          ) : (
            <FlatList
              data={availableItems}
              keyExtractor={(i) => i._id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  accessibilityRole="button"
                  disabled={busy}
                  style={[styles.offerCard, busy && { opacity: 0.5 }]}
                  onPress={() => handleExchangeRequest(item._id)}
                >
                  <Text style={styles.offerName}>{item.name}</Text>
                  <Text>₹{item.worth ?? 0}</Text>
                </TouchableOpacity>
              )}
            />
          )}
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.cancelButton}
            disabled={busy}
            onPress={() => setModalVisible(false)}
          >
            <Text style={styles.cancelButtonText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fallback: { flex: 1, justifyContent: "center", alignItems: "center", padding: 20 },
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  info: {
    padding: 20,
    maxWidth: 900,
    width: "100%",
    alignSelf: "center",
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    marginBottom: 24,
  },
  titleColumn: {
    flex: 1,
    marginRight: 12,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    marginBottom: 7,
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 6,
    color: colors.text,
  },
  price: {
    fontSize: 18,
    color: colors.success,
    fontWeight: "800",
  },
  priceBadge: {
    maxWidth: "48%",
    backgroundColor: "#E9F7F2",
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 10,
    alignItems: "flex-end",
  },
  priceLabel: {
    color: colors.muted,
    fontSize: 11,
    marginBottom: 2,
  },
  owner: {
    fontSize: 14,
    color: colors.muted,
  },
  detailSection: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 14,
  },
  description: {
    fontSize: 16,
    lineHeight: 25,
    color: colors.text,
    marginTop: 8,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: "700",
  },
  locationCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 18,
  },
  locationIcon: {
    color: colors.primary,
    fontSize: 24,
    marginRight: 12,
  },
  locationText: {
    flex: 1,
  },
  address: {
    fontSize: 14,
    color: colors.muted,
    lineHeight: 21,
    marginTop: 5,
  },
  requestButton: {
    backgroundColor: colors.primary,
    borderRadius: 16,
    paddingHorizontal: 20,
    paddingVertical: 16,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
    elevation: 4,
  },
  requestButtonDisabled: {
    backgroundColor: colors.muted,
    shadowOpacity: 0,
    elevation: 0,
  },
  requestButtonText: {
    flexShrink: 1,
    color: colors.surface,
    fontWeight: "800",
    fontSize: 15,
  },
  requestButtonArrow: {
    color: colors.surface,
    fontSize: 20,
    marginLeft: 10,
  },
  modalContainer: {
    flex: 1,
    padding: 20,
    marginTop: 50,
    backgroundColor: colors.background,
  },
  modalEyebrow: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1,
    textAlign: "center",
  },
  modalTitle: {
    fontSize: 23,
    fontWeight: "800",
    marginBottom: 20,
    marginTop: 5,
    textAlign: "center",
    color: colors.text,
  },
  emptyOffer: {
    textAlign: "center",
    marginTop: 20,
    color: colors.muted,
    lineHeight: 22,
  },
  offerCard: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  offerName: {
    flex: 1,
    marginRight: 10,
    fontSize: 16,
    fontWeight: "700",
    color: colors.text,
  },
  cancelButton: {
    minHeight: 48,
    alignItems: "center",
    padding: 14,
    marginTop: 12,
  },
  cancelButtonText: {
    color: colors.danger,
    fontWeight: "700",
  },
});
