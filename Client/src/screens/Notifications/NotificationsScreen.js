import React, { useCallback, useEffect, useRef, useSyncExternalStore } from "react";
import {
  ActivityIndicator, Alert, AppState, FlatList, Platform, StyleSheet,
  Text, TouchableOpacity, View,
} from "react-native";
import { useDrawerStatus } from "@react-navigation/drawer";
import { useFocusEffect } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../theme";

function watchForeground(refresh) {
  const listener = AppState.addEventListener("change", state => {
    if (state === "active") refresh();
  });
  return () => listener.remove();
}

export function NotificationLabel({ color, inbox }) {
  const status = useDrawerStatus();
  const { unread } = useSyncExternalStore(inbox.subscribe, inbox.snapshot);
  useEffect(() => {
    if (status !== "open") return;
    inbox.refreshCount();
    return watchForeground(inbox.refreshCount);
  }, [status, inbox]);

  return (
    <View style={styles.line}>
      <Text style={[styles.label, { color }]}>Notifications</Text>
      {unread > 0 && <Text style={styles.badge} accessibilityLabel={`${unread} unread`}>{unread}</Text>}
    </View>
  );
}

function Action({ label, disabled, onPress, accessibilityLabel = label }) {
  return (
    <TouchableOpacity
      style={styles.action}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={[styles.actionText, disabled && styles.disabled]}>{label}</Text>
    </TouchableOpacity>
  );
}

export default function NotificationsScreen({ inbox }) {
  const { rows, unread, next, busy, error } = useSyncExternalStore(inbox.subscribe, inbox.snapshot);
  const { bottom } = useSafeAreaInsets();
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    inbox.load();
    const stop = watchForeground(inbox.load);
    return () => {
      focused.current = false;
      stop();
    };
  }, [inbox]));

  const confirmAll = () => {
    const message = "This marks notifications on every page as read. This can’t be undone.";
    const confirm = () => {
      if (focused.current) inbox.markAll();
    };
    if (Platform.OS === "web") {
      if (window.confirm(message)) confirm();
    } else {
      Alert.alert("Mark all as read?", message, [
        { text: "Cancel", style: "cancel" },
        { text: "Mark all as read", onPress: confirm },
      ]);
    }
  };

  const disabled = Boolean(busy);
  return (
    <View style={styles.screen}>
      <View style={styles.toolbar}>
        <View style={styles.line}>
          <Text style={styles.count} accessibilityLiveRegion="polite">
            {unread === null ? (busy ? "Loading…" : "Count unavailable") : `${unread} unread`}
          </Text>
          <Action label="Refresh" disabled={disabled} onPress={() => inbox.load()} />
        </View>
        {unread > 0 && <Action label="Mark all as read" disabled={disabled} onPress={confirmAll} />}
        {error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </View>
      <FlatList
        data={rows}
        contentContainerStyle={[styles.list, { paddingBottom: 16 + bottom }]}
        keyExtractor={item => item._id}
        refreshing={busy === "refresh"}
        onRefresh={() => inbox.load()}
        ListEmptyComponent={!busy && !error ? <Text style={styles.empty}>No notifications yet</Text> : null}
        ListFooterComponent={busy === "more" ? <ActivityIndicator color={colors.primary} /> : next ? (
          <Action label="Load more" disabled={disabled} onPress={() => inbox.load(next)} />
        ) : null}
        renderItem={({ item }) => (
          <View style={[styles.card, !item.read && styles.newCard]}>
            <View style={styles.line}>
              <Text style={styles.title}>{item.title}</Text>
              <Text style={item.read ? styles.date : styles.unread}>{item.read ? "Read" : "Unread"}</Text>
            </View>
            <Text style={styles.body}>{item.body}</Text>
            <Text style={styles.date}>{new Date(item.createdAt).toLocaleString()}</Text>
            {!item.read && (
              <Action
                label="Mark as read"
                accessibilityLabel={`Mark as read: ${item.title}`}
                disabled={disabled}
                onPress={() => inbox.mark(item._id)}
              />
            )}
          </View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  line: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  label: { fontSize: 15, fontWeight: "600", flexShrink: 1 },
  badge: {
    backgroundColor: colors.primaryDark, color: colors.surface, borderRadius: 14,
    paddingVertical: 3, paddingHorizontal: 8, fontSize: 13, fontWeight: "700",
  },
  toolbar: { paddingHorizontal: 18, paddingTop: 10 },
  count: { fontSize: 22, fontWeight: "700", color: colors.text, flexShrink: 1 },
  list: { padding: 16 },
  card: {
    padding: 16, marginBottom: 12, borderRadius: 16, borderWidth: 1,
    borderColor: colors.border, backgroundColor: colors.surface,
  },
  newCard: { borderLeftWidth: 4, borderLeftColor: colors.primary },
  title: { flex: 1, color: colors.text, fontWeight: "700", fontSize: 17 },
  unread: { color: colors.primaryDark, fontSize: 13, fontWeight: "700" },
  body: { marginVertical: 10, color: colors.text, fontSize: 15, lineHeight: 22 },
  date: { fontSize: 13, color: colors.muted },
  action: { alignSelf: "flex-start", justifyContent: "center", minHeight: 48 },
  actionText: { color: colors.primaryDark, fontWeight: "600", fontSize: 15 },
  disabled: { color: colors.muted },
  error: { color: colors.danger, fontSize: 15 },
  empty: { marginVertical: 48, color: colors.muted, fontSize: 16, textAlign: "center" },
});
