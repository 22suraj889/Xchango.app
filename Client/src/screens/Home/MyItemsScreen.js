import React, { useState, useCallback, useRef } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import client from "../../api/client";
import { readError, READ_TIMEOUT, writeError, WRITE_TIMEOUT, isUnconfirmed } from "../../utils/network";
import ImageCarousel from "../../components/ImageCarousel";
import { colors } from "../../theme";

export default function MyItemsScreen({ navigation }) {
  const { bottom } = useSafeAreaInsets();
  const latestRequest = useRef(0);
  const deleting = useRef(false);
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState([]);
  const [failure, setFailure] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchMyItems = useCallback(async () => {
    const request = ++latestRequest.current;
    setFailure(null);
    setLoading(true);
    try {
      const { data } = await client.get("/items/mine", { timeout: READ_TIMEOUT });
      if (request === latestRequest.current) setItems(data.items || []);
    } catch (error) {
      if (request === latestRequest.current) setFailure(readError(error, "Couldn’t load your items."));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, []);

  // Focus covers both first display and returning from an edit.
  useFocusEffect(
    useCallback(() => {
      fetchMyItems();
    }, [fetchMyItems])
  );

  const handleDelete = (itemId, itemName) => {
    if (Platform.OS === "web") {
      const confirmed = window.confirm(
        `Are you sure you want to delete "${itemName}"?`
      );
      if (confirmed) {
        performDelete(itemId);
      }
    } else {
      Alert.alert("Delete Item", `Are you sure you want to delete "${itemName}"?`, [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => performDelete(itemId),
        },
      ]);
    }
  };

  const performDelete = async (itemId) => {
    if (deleting.current) return;
    deleting.current = true;
    setBusy(true);
    try {
      await client.delete(`/items/${itemId}`, { timeout: WRITE_TIMEOUT });
      latestRequest.current++;
      setLoading(false);
      setItems((prev) => prev.filter((i) => i._id !== itemId));
    } catch (error) {
      const msg = writeError(error, "My Items", "Failed to delete item");
      if (isUnconfirmed(error)) {
        latestRequest.current++;
        setLoading(false);
        setFailure(msg);
        return;
      }
      if (Platform.OS === "web") {
        window.alert(msg);
      } else {
        Alert.alert("Error", msg);
      }
    } finally {
      deleting.current = false;
      setBusy(false);
    }
  };

  const statusColor = (status) => {
    switch (status) {
      case "AVAILABLE":
        return colors.success;
      case "PENDING":
        return "#C58A10";
      case "EXCHANGED":
        return colors.muted;
      default:
        return colors.muted;
    }
  };

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <ImageCarousel images={item.images || []} height={200} />
      <View style={styles.info}>
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <View
            style={[
              styles.statusBadge,
              {
                backgroundColor:
                  (item.isForExchange === false
                    ? colors.muted
                    : statusColor(item.status)) + "20",
              },
            ]}
          >
            <Text
              style={[
                styles.statusText,
                {
                  color:
                    item.isForExchange === false
                      ? colors.muted
                      : statusColor(item.status),
                },
              ]}
            >
              {item.isForExchange === false ? "NOT FOR EXCHANGE" : item.status}
            </Text>
          </View>
        </View>
        <Text style={styles.worth}>Worth ₹{item.worth ?? 0}</Text>
        {item.description ? (
          <Text style={styles.description} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}
        <Text style={styles.address} numberOfLines={1}>
          📍 {item.address || `${item.city}, ${item.state}`}
        </Text>
        <Text style={styles.date}>
          Listed {new Date(item.createdAt).toLocaleDateString()}
        </Text>

        <View style={styles.actions}>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.editBtn}
            activeOpacity={0.7}
            onPress={() => {
              navigation.navigate("EditItem", { item });
            }}
          >
            <Text style={styles.editBtnText}>✏️ Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            accessibilityRole="button"
            disabled={busy || loading || Boolean(failure)}
            style={[styles.deleteBtn, (busy || loading || failure) && { opacity: 0.5 }]}
            activeOpacity={0.7}
            onPress={() => handleDelete(item._id, item.name)}
          >
            <Text style={styles.deleteBtnText}>🗑 Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Text style={styles.emptyIcon}>📦</Text>
      <Text style={styles.emptyTitle}>No items yet</Text>
      <Text style={styles.emptySubtitle}>
        Tap "+ Add Item" to list your first item for exchange!
      </Text>
      <TouchableOpacity
        accessibilityRole="button"
        style={styles.addBtn}
        onPress={() => navigation.navigate("Home", { screen: "AddItem" })}
      >
        <Text style={styles.addBtnText}>+ Add Item</Text>
      </TouchableOpacity>
    </View>
  );

  return (
    <View style={styles.container}>
      <View style={styles.pageHeader}>
        <View>
          <Text style={styles.pageTitle}>My items</Text>
          <Text style={styles.pageSubtitle}>Manage the things you have listed.</Text>
        </View>
        <TouchableOpacity
          accessibilityRole="button"
          style={styles.addBtn}
          onPress={() => navigation.navigate("Home", { screen: "AddItem" })}
        >
          <Text style={styles.addBtnText}>+ Add item</Text>
        </TouchableOpacity>
      </View>
      {failure && (
        <View style={styles.retry}>
          <Text accessibilityRole="alert" style={{ color: colors.text }}>{failure}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={fetchMyItems} style={styles.retryButton}>
            <Text style={{ color: colors.primaryDark, fontWeight: "700" }}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
      {loading && !items.length ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading your items...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={[items.length === 0 ? styles.emptyList : styles.list, { paddingBottom: bottom + 20 }]}
          refreshing={loading}
          onRefresh={fetchMyItems}
          ListEmptyComponent={failure ? null : renderEmpty}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  retry: { paddingHorizontal: 12, paddingTop: 8, alignItems: "center", justifyContent: "center" },
  retryButton: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
  container: {
    flex: 1,
    backgroundColor: colors.background,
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
    paddingHorizontal: 14,
    width: "100%",
    maxWidth: 1040,
    alignSelf: "center",
  },
  emptyList: {
    flexGrow: 1,
  },
  pageHeader: {
    flexWrap: "wrap",
    gap: 8,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 8,
    width: "100%",
    maxWidth: 1040,
    alignSelf: "center",
  },
  pageTitle: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
  },
  pageSubtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 4,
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
    padding: 14,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  name: {
    fontSize: 17,
    fontWeight: "700",
    color: colors.text,
    flex: 1,
    marginRight: 8,
  },
  statusBadge: {
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 10,
  },
  statusText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase",
  },
  description: {
    fontSize: 14,
    color: colors.muted,
    marginBottom: 6,
    lineHeight: 20,
  },
  worth: {
    color: colors.success,
    fontSize: 14,
    fontWeight: "700",
    marginBottom: 6,
  },
  address: {
    fontSize: 13,
    color: colors.muted,
    marginBottom: 4,
  },
  date: {
    fontSize: 12,
    color: colors.muted,
    marginBottom: 10,
  },
  actions: {
    flexDirection: "row",
    gap: 10,
  },
  editBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  editBtnText: {
    color: colors.surface,
    fontWeight: "700",
    fontSize: 15,
  },
  deleteBtn: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1.5,
    borderColor: colors.danger,
  },
  deleteBtnText: {
    color: colors.danger,
    fontWeight: "700",
    fontSize: 15,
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
    marginBottom: 20,
  },
  addBtn: {
    minHeight: 48,
    justifyContent: "center",
    backgroundColor: colors.primary,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 12,
  },
  addBtnText: {
    color: colors.surface,
    fontWeight: "700",
    fontSize: 15,
  },
});
