import React, { useState, useRef, useCallback, useContext } from "react";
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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import client from "../../api/client";
import { readError, READ_TIMEOUT, writeError, WRITE_TIMEOUT, isUnconfirmed } from "../../utils/network";
import { colors } from "../../theme";
import { AuthContext } from "../../context/AuthContext";

export default function ExchangesListScreen({ navigation }) {
  const { bottom } = useSafeAreaInsets();
  const latestRequest = useRef(0);
  const [refreshVersion, refresh] = React.useReducer(n => n + 1, 0);
  const [activeTab, setActiveTab] = useState("active"); // 'active' or 'history'
  const [byTab, setByTab] = useState({});
  const exchanges = byTab[activeTab] || [];
  const writing = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState(null);
  const [loading, setLoading] = useState(false);
  const { user } = useContext(AuthContext);

  const fetchExchanges = useCallback(async () => {
    const request = ++latestRequest.current;
    setFailure(null);
    setLoading(true);
    try {
      const endpoint =
        activeTab === "active" ? "/exchanges/active" : "/exchanges/history";
      const { data } = await client.get(endpoint, { timeout: READ_TIMEOUT });
      if (request === latestRequest.current) setByTab(previous => ({ ...previous, [activeTab]: data.exchanges }));
    } catch (error) {
      if (request === latestRequest.current) setFailure(readError(error, "Couldn’t load exchanges."));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [activeTab]);

  useFocusEffect(
    useCallback(() => {
      fetchExchanges();
    }, [fetchExchanges, refreshVersion])
  );

  const changeExchange = async (action, exchangeId) => {
    if (writing.current) return;
    writing.current = true;
    setBusy(true);
    try {
      const { data } = await client.post(`/exchanges/${action}`, { exchangeId }, { timeout: WRITE_TIMEOUT });
      if (data.success) {
        if (action === "accept") Alert.alert("Success", "Exchange accepted! Chat created.");
        else Alert.alert("Deleted", "Exchange request deleted.");
        setByTab(previous => ({
          ...previous,
          active: previous.active?.filter(row => row._id !== exchangeId),
        }));
        refresh();
      }
    } catch (error) {
      const message = writeError(error, "Exchanges", "Couldn’t update this exchange.");
      if (isUnconfirmed(error)) {
        latestRequest.current++;
        setLoading(false);
        setFailure(message);
      } else {
        Alert.alert("Error", message);
      }
    } finally {
      writing.current = false;
      setBusy(false);
    }
  };

  const disabled = busy || loading || Boolean(failure);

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
          <Text style={styles.owner}>Owner: {item.owner?.username || "Unknown"}</Text>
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
          <Text style={styles.owner}>By: {item.requester?.username || "Unknown"}</Text>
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
            accessibilityRole="button"
            disabled={disabled}
            style={[styles.btn, styles.deleteBtn, disabled && { opacity: 0.5 }]}
            onPress={() => changeExchange("delete", item._id)}
          >
            <Text style={styles.btnText}>Delete</Text>
          </TouchableOpacity>

          {item.owner?._id === user?._id && (
            <TouchableOpacity
              accessibilityRole="button"
              disabled={disabled}
              style={[styles.btn, styles.acceptBtn, disabled && { opacity: 0.5 }]}
              onPress={() => changeExchange("accept", item._id)}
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
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "active" }}
          style={[styles.tab, activeTab === "active" && styles.activeTab]}
          disabled={busy}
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
          accessibilityRole="tab"
          accessibilityState={{ selected: activeTab === "history" }}
          style={[styles.tab, activeTab === "history" && styles.activeTab]}
          disabled={busy}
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

      {failure && (
        <View style={styles.retry}>
          <Text accessibilityRole="alert" style={{ color: colors.text }}>{failure}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={fetchExchanges} style={styles.retryButton}>
            <Text style={{ color: colors.primaryDark, fontWeight: "700" }}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
      {loading && !exchanges.length ? (
        <ActivityIndicator
          size="large"
          color={colors.primary}
          style={{ marginTop: 20 }}
        />
      ) : (
        <FlatList
          data={exchanges}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          contentContainerStyle={[styles.list, { paddingBottom: 20 + bottom }]}
          ListEmptyComponent={failure ? null :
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
  retry: { paddingHorizontal: 12, paddingTop: 8, alignItems: "center", justifyContent: "center" },
  retryButton: { minHeight: 48, justifyContent: "center", paddingHorizontal: 16 },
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
    minHeight: 48,
    justifyContent: "center",
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 12,
  },
  activeTab: {
    backgroundColor: colors.softBlue,
  },
  tabText: {
    textAlign: "center",
    fontSize: 16,
    color: colors.muted,
  },
  activeTabText: {
    color: colors.primary,
    fontWeight: "bold",
  },
  list: {
    paddingHorizontal: 12,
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
    color: colors.text,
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
    flexWrap: "wrap",
    rowGap: 8,
    flexDirection: "row",
    marginTop: 15,
    justifyContent: "flex-end",
  },
  btn: {
    minHeight: 48,
    justifyContent: "center",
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
