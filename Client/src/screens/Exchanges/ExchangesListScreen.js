import React, { useState, useEffect } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
} from "react-native";
import client from "../../api/client";

export default function ExchangesListScreen({ navigation }) {
  const [activeTab, setActiveTab] = useState("active"); // 'active' or 'history'
  const [exchanges, setExchanges] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchExchanges();
  }, [activeTab]);

  const fetchExchanges = async () => {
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
  };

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
          <Text style={styles.itemName}>{item.requestedItem.name}</Text>
          <Text style={styles.owner}>Owner: {item.owner.username}</Text>
        </View>
        <View style={styles.iconContainer}>
          <Text style={{ fontSize: 24 }}>⇄</Text>
        </View>
        <View style={styles.itemInfo}>
          <Text style={styles.label}>Offered:</Text>
          <Text style={styles.itemName}>{item.offeredItem.name}</Text>
          <Text style={styles.owner}>By: {item.requester.username}</Text>
        </View>
      </View>

      <View style={styles.statusRow}>
        <Text style={[styles.status, { color: getStatusColor(item.status) }]}>
          Status: {item.status}
        </Text>
        <Text style={styles.date}>
          {new Date(item.createdAt).toLocaleDateString()}
        </Text>
      </View>

      {activeTab === "active" && item.status === "PENDING" && (
        <View style={styles.actions}>
          {/* Show Accept only if I am the owner of the requested item */}
          <TouchableOpacity
            style={[styles.btn, styles.deleteBtn]}
            onPress={() => handleDelete(item._id)}
          >
            <Text style={styles.btnText}>Delete</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.btn, styles.acceptBtn]}
            onPress={() => handleAccept(item._id)}
          >
            <Text style={styles.btnText}>Accept</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  const getStatusColor = (status) => {
    switch (status) {
      case "ACCEPTED":
        return "green";
      case "DELETED":
        return "red";
      default:
        return "orange";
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
    backgroundColor: "#f5f5f5",
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: "#fff",
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
  },
  activeTab: {
    borderBottomWidth: 2,
    borderBottomColor: "#007AFF",
  },
  tabText: {
    fontSize: 16,
    color: "#666",
  },
  activeTabText: {
    color: "#007AFF",
    fontWeight: "bold",
  },
  list: {
    padding: 10,
  },
  card: {
    backgroundColor: "#fff",
    borderRadius: 10,
    padding: 15,
    marginBottom: 15,
    elevation: 2,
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
    color: "#888",
    marginBottom: 2,
  },
  itemName: {
    fontWeight: "bold",
    fontSize: 16,
  },
  owner: {
    fontSize: 12,
    color: "#666",
  },
  iconContainer: {
    paddingHorizontal: 10,
  },
  statusRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 5,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  status: {
    fontWeight: "bold",
  },
  date: {
    fontSize: 12,
    color: "#888",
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
    backgroundColor: "#dc3545",
  },
  acceptBtn: {
    backgroundColor: "#28a745",
  },
  btnText: {
    color: "#fff",
    fontWeight: "bold",
  },
  emptyText: {
    textAlign: "center",
    marginTop: 50,
    color: "#888",
  },
});
