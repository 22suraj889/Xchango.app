import React, { useState, useEffect, useRef } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import client from "../../api/client";
import { readError, READ_TIMEOUT } from "../../utils/network";
import { useContext } from "react";
import { AuthContext } from "../../context/AuthContext";
import { colors } from "../../theme";

export default function ChatListScreen({ navigation }) {
  const { bottom } = useSafeAreaInsets();
  const latestRequest = useRef(0);
  const [chats, setChats] = useState([]);
  const [failure, setFailure] = useState(null);
  const [loading, setLoading] = useState(true);
  const { user } = useContext(AuthContext);

  useEffect(() => {
    const unsubscribe = navigation.addListener("focus", () => {
      fetchChats();
    });
    return unsubscribe;
  }, [navigation]);

  const fetchChats = async () => {
    const request = ++latestRequest.current;
    setFailure(null);
    setLoading(true);
    try {
      const { data } = await client.get("/chats", { timeout: READ_TIMEOUT });
      if (request === latestRequest.current) setChats(data.chats);
    } catch (error) {
      if (request === latestRequest.current) setFailure(readError(error, "Couldn’t load chats."));
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  };

  const renderItem = ({ item }) => {
    // Find the other participant
    const otherParticipant = item.participants.find(
      (p) => p._id !== user._id
    );

    return (
      <TouchableOpacity
        accessibilityRole="button"
        style={styles.card}
        onPress={() =>
          navigation.navigate("Chat", {
            chatId: item._id,
            name: otherParticipant?.username || "Unknown",
          })
        }
      >
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {otherParticipant?.username?.charAt(0).toUpperCase() || "?"}
          </Text>
        </View>
        <View style={styles.info}>
          <View style={styles.topRow}>
            <Text style={styles.name}>
              {otherParticipant?.username || "Unknown"}
            </Text>
            {item.lastMessage?.timestamp && (
              <Text style={styles.time}>
                {new Date(item.lastMessage.timestamp).toLocaleDateString()}
              </Text>
            )}
          </View>
          <View style={styles.bottomRow}>
            <Text style={styles.lastMsg} numberOfLines={1}>
              {item.lastMessage?.text || "No messages yet"}
            </Text>
            {item.unreadCount > 0 && (
              <View style={styles.badge}>
                <Text style={styles.badgeText}>{item.unreadCount}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Messages</Text>
        <Text style={styles.headerSubtitle}>
          Stay in touch with your exchange partners.
        </Text>
      </View>
      {failure && (
        <View style={styles.retry}>
          <Text accessibilityRole="alert" style={{ color: colors.text }}>{failure}</Text>
          <TouchableOpacity accessibilityRole="button" onPress={fetchChats} style={styles.retryButton}>
            <Text style={{ color: colors.primaryDark, fontWeight: "700" }}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
      {loading && !chats.length ? (
        <ActivityIndicator style={{ marginTop: 20 }} color={colors.primary} />
      ) : (
        <FlatList
          data={chats}
          renderItem={renderItem}
          keyExtractor={(item) => item._id}
          ListEmptyComponent={failure ? null :
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyIcon}>✉</Text>
              <Text style={styles.emptyTitle}>No chats yet</Text>
              <Text style={styles.emptyText}>
                Once an exchange is accepted, you can message the other member here.
              </Text>
            </View>
          }
          contentContainerStyle={[chats.length === 0 ? styles.emptyList : styles.list, { paddingBottom: bottom + 20 }]}
          refreshing={loading}
          onRefresh={fetchChats}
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
  header: {
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 8,
  },
  headerTitle: {
    color: colors.text,
    fontSize: 24,
    fontWeight: "800",
  },
  headerSubtitle: {
    color: colors.muted,
    fontSize: 13,
    marginTop: 4,
  },
  card: {
    flexDirection: "row",
    padding: 16,
    marginHorizontal: 14,
    marginTop: 10,
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    shadowColor: colors.text,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 1,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.primary,
    justifyContent: "center",
    alignItems: "center",
    marginRight: 15,
  },
  avatarText: {
    color: "#fff",
    fontSize: 20,
    fontWeight: "800",
  },
  info: {
    flex: 1,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 5,
  },
  name: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 16,
    fontWeight: "bold",
  },
  time: {
    fontSize: 12,
    color: colors.muted,
  },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  lastMsg: {
    fontSize: 14,
    color: colors.muted,
    flex: 1,
  },
  badge: {
    backgroundColor: colors.primaryDark,
    borderRadius: 10,
    minWidth: 20,
    minHeight: 20,
    justifyContent: "center",
    alignItems: "center",
    marginLeft: 10,
    paddingHorizontal: 5,
  },
  badgeText: {
    color: "#fff",
    fontSize: 10,
    fontWeight: "bold",
  },
  emptyText: {
    textAlign: "center",
    color: colors.muted,
    lineHeight: 21,
  },
  list: {
    width: "100%",
    maxWidth: 800,
    alignSelf: "center",
  },
  emptyList: {
    flexGrow: 1,
    justifyContent: "center",
  },
  emptyContainer: {
    alignItems: "center",
    padding: 32,
    maxWidth: 420,
    alignSelf: "center",
  },
  emptyIcon: {
    color: colors.primary,
    fontSize: 40,
    marginBottom: 12,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 20,
    fontWeight: "800",
    marginBottom: 8,
  },
});
