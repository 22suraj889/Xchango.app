import React, { useState, useCallback, useContext } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import client from "../../api/client";
import { colors } from "../../theme";
import { AuthContext } from "../../context/AuthContext";

export default function ExchangesListScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState("active"); // 'active' or 'history'
  const [exchanges, setExchanges] = useState([]);
  const [loading, setLoading] = useState(false);
  const { user } = useContext(AuthContext);

  const fetchExchanges = useCallback(async () => {
    setLoading(true);
    try {
      const endpoint =
        activeTab === "active" ? "/exchanges/active" : "/exchanges/history";
      const { data } = await client.get(endpoint);
      setExchanges(data.exchanges);
    } catch (error) {
      console.log("Error fetching exchanges:", error);
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useFocusEffect(
    useCallback(() => {
      fetchExchanges();
    }, [fetchExchanges])
  );

  const handleAccept = async (exchangeId) => {
    try {
      const { data } = await client.post("/exchanges/accept", { exchangeId });
      if (data.success) {
        Alert.alert("Success", "Exchange accepted! Chat created.");
        fetchExchanges(); // Refresh list
        // Optionally navigate to chat: navigation.navigate('Chat', { chatId: data.chatId })
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Failed to accept");
    }
  };

  const handleDelete = async (exchangeId) => {
    try {
      const { data } = await client.post("/exchanges/delete", { exchangeId });
      if (data.success) {
        Alert.alert("Deleted", "Exchange request deleted.");
        fetchExchanges();
      }
    } catch (error) {
      Alert.alert("Error", error.response?.data?.error || "Failed to delete");
    }
  };

  const renderItem = ({ item }) => (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.itemInfo}>
          <Text style={styles.label}>Requested:</Text>
          <Text style={styles.itemName}>
            {item.requestedItem?.name ||
              item.requestedItemName ||
              "Item unavailable"}
          </Text>
          <Text style={styles.owner}>Owner: {item.owner.username}</Text>
        </View>
        <View style={styles.iconContainer}>
          <Text style={{ fontSize: 24 }}>⇄</Text>
        </View>
        <View style={styles.itemInfo}>
          <Text style={styles.label}>Offered:</Text>
          <Text style={styles.itemName}>
            {item.offeredItem?.name ||
              item.offeredItemName ||
              "Item unavailable"}
          </Text>
          <Text style={styles.owner}>By: {item.requester.username}</Text>
        </View>
      </View>

      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusBadge,
            { backgroundColor: `${getStatusColor(item.status)}18` },
          ]}
        >
          <Text style={[styles.status, { color: getStatusColor(item.status) }]}>
            {item.status}
          </Text>
        </View>
        <Text style={styles.date}>
          {new Date(item.createdAt).toLocaleDateString()}
        </Text>
      </View>

      {activeTab === "active" && item.status === "PENDING" && (
        <View style={styles.actions}>
          <TouchableOpacity
            style={[styles.btn, styles.deleteBtn]}
            onPress={() => handleDelete(item._id)}
          >
            <Text style={styles.btnText}>Delete</Text>
          </TouchableOpacity>

          {item.owner?._id === user?._id && (
            <TouchableOpacity
              style={[styles.btn, styles.acceptBtn]}
              onPress={() => handleAccept(item._id)}
            >
              <Text style={styles.btnText}>Accept</Text>
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );

  const getStatusColor = (status) => {
    switch (status) {
      case "ACCEPTED":
        return colors.success;
      case "DELETED":
        return colors.danger;
      default:
        return colors.warning;
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === "active" && styles.activeTab]}
          onPress={() => setActiveTab("active")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "active" && styles.activeTabText,
            ]}
          >
            Active Requests
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === "history" && styles.activeTab]}
          onPress={() => setActiveTab("history")}
        >
          <Text
            style={[
              styles.tabText,
              activeTab === "history" && styles.activeTabText,
            ]}
          >
            History (7 Days)
          </Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#007AFF"
          style={{ marginTop: 20 }}
        />
      ) : (
        <FlatList
          data={exchanges}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.emptyText}>No exchanges found.</Text>
          }
          refreshing={loading}
          onRefresh={fetchExchanges}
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
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    padding: 6,
    margin: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 12,
  },
  activeTab: {
    backgroundColor: colors.softBlue,
  },
  tabText: {
    fontSize: 16,
    color: colors.muted,
  },
  activeTabText: {
    color: colors.primary,
    fontWeight: "bold",
  },
  list: {
    paddingHorizontal: 12,
    paddingBottom: 20,
    width: "100%",
    maxWidth: 1000,
    alignSelf: "center",
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 18,
    padding: 18,
    marginBottom: 15,
    borderWidth: 1,
    borderColor: colors.border,
    elevation: 1,
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  itemInfo: {
    flex: 1,
  },
  label: {
    fontSize: 12,
    color: colors.muted,
    marginBottom: 2,
  },
  itemName: {
    fontWeight: "bold",
    fontSize: 16,
  },
  owner: {
    fontSize: 12,
    color: colors.muted,
  },
  iconContainer: {
    paddingHorizontal: 10,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  statusBadge: {
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  status: {
    fontWeight: "800",
    fontSize: 12,
  },
  date: {
    fontSize: 12,
    color: colors.muted,
  },
  actions: {
    flexDirection: "row",
    marginTop: 15,
    justifyContent: "flex-end",
  },
  btn: {
    paddingVertical: 8,
    paddingHorizontal: 15,
    borderRadius: 5,
    marginLeft: 10,
  },
  deleteBtn: {
    backgroundColor: colors.danger,
    borderRadius: 10,
  },
  acceptBtn: {
    backgroundColor: colors.success,
    borderRadius: 10,
  },
  btnText: {
    color: "#fff",
    fontWeight: "bold",
  },
  emptyText: {
    textAlign: "center",
    marginTop: 50,
    color: colors.muted,
  },
});
