import React, { useState, useEffect, useCallback } from "react";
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
import client from "../../api/client";
import ImageCarousel from "../../components/ImageCarousel";
import { colors } from "../../theme";

export default function MyItemsScreen({ navigation }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchMyItems = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await client.get("/items/mine");
      setItems(data.items || []);
    } catch (error) {
      console.log("Error fetching my items:", error);
      if (Platform.OS === "web") {
        window.alert("Failed to load your items");
      } else {
        Alert.alert("Error", "Failed to load your items");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMyItems();
  }, [fetchMyItems]);

  // Re-fetch when screen comes back into focus (e.g. after editing)
  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      fetchMyItems();
    });
    return unsubscribe;
  }, [navigation, fetchMyItems]);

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
    try {
      await client.delete(`/items/${itemId}`);
      setItems((prev) => prev.filter((i) => i._id !== itemId));
    } catch (error) {
      const msg = error.response?.data?.error || "Failed to delete item";
      if (Platform.OS === "web") {
        window.alert(msg);
      } else {
        Alert.alert("Error", msg);
      }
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
            style={styles.editBtn}
            activeOpacity={0.7}
            onPress={() => {
              navigation.navigate("EditItem", { item });
            }}
          >
            <Text style={styles.editBtnText}>✏️ Edit</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.deleteBtn}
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
          style={styles.addBtn}
          onPress={() => navigation.navigate("Home", { screen: "AddItem" })}
        >
          <Text style={styles.addBtnText}>+ Add item</Text>
        </TouchableOpacity>
      </View>
      {loading ? (
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading your items...</Text>
        </View>
      ) : (
        <FlatList
          data={items}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={
            items.length === 0 ? styles.emptyList : styles.list
          }
          refreshing={loading}
          onRefresh={fetchMyItems}
          ListEmptyComponent={renderEmpty}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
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
    paddingBottom: 20,
    width: "100%",
    maxWidth: 1040,
    alignSelf: "center",
  },
  emptyList: {
    flex: 1,
  },
  pageHeader: {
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
