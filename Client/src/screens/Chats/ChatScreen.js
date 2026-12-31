import React, {
  useState,
  useEffect,
  useContext,
  useRef,
  useCallback,
} from "react";
import {
  View,
  Text,
  FlatList,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Keyboard,
  KeyboardAvoidingView,
  AppState,
  Platform,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import io from "socket.io-client";
import client, { API_BASE_URL } from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { colors } from "../../theme";
import { getItem } from "../../utils/storage";
import { hasNewReply } from "../../utils/chatRecovery";
import { randomUUID } from "expo-crypto";
import { isUnconfirmed, readError, READ_TIMEOUT, writeError } from "../../utils/network";

const web = Platform.OS === "web";
const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, "");

function AndroidChatLayout({ children }) {
  const viewport = useRef(null);
  const { bottom, top: topInset } = useSafeAreaInsets();
  const [overlap, setOverlap] = useState(null);
  const measure = useCallback(() => {
    const keyboardTop = Keyboard.metrics()?.screenY;
    if (keyboardTop == null) {
      setOverlap(null);
      return;
    }
    // Measure the outer viewport, whose height stays independent of our padding.
    // Subtract only the part Android hasn't already resized above the keyboard.
    viewport.current?.measureInWindow((x, y, width, height) => {
      // Android reports window y relative to the visible frame, but IME y on screen.
      if (Keyboard.metrics()?.screenY === keyboardTop) {
        setOverlap(Math.max(0, y + height + topInset - keyboardTop));
      }
    });
  }, [topInset]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", measure);
    const hide = Keyboard.addListener("keyboardDidHide", measure);
    measure();
    return () => {
      show.remove();
      hide.remove();
    };
  }, [measure]);

  return (
    <View
      ref={viewport}
      collapsable={false}
      onLayout={measure}
      style={[styles.container, { paddingBottom: overlap ?? bottom }]}
    >
      {children}
    </View>
  );
}

const ChatLayout = Platform.OS === "android" ? AndroidChatLayout : KeyboardAvoidingView;

export default function ChatScreen({ route }) {
  // A route change must discard the previous room's messages and cursor.
  return <Conversation key={route.params.chatId} chatId={route.params.chatId} />;
}

function Conversation({ chatId }) {
  const { user } = useContext(AuthContext);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const sendingRef = useRef(false);
  const [sendError, setSendError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [disconnected, setDisconnected] = useState(false);
  const [pending, setPending] = useState(null);
  const [retryVersion, setRetryVersion] = useState(0);
  const [checkedVersion, setCheckedVersion] = useState(0);
  const flatListRef = useRef(null);
  const lastSync = useRef(null);
  const focused = useIsFocused();
  const [appState, setAppState] = useState(AppState.currentState);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", setAppState);
    return () => subscription?.remove();
  }, []);

  const mergeMessages = useCallback((incoming) => {
    setMessages((current) => {
      const byId = new Map(current.map(message => [message._id, message]));
      for (const message of incoming) byId.set(message._id, message);
      return [...byId.values()].sort((a, b) =>
        new Date(b.createdAt) - new Date(a.createdAt) || b._id.localeCompare(a._id)
      );
    });
  }, []);

  useEffect(() => {
    if (!focused || appState !== "active") return;

    const controller = new AbortController();
    const { signal } = controller;
    let socket;
    const active = () => !signal.aborted && AppState.currentState === "active";
    const inbound = message => (message.sender?._id ?? message.sender) !== user._id;

    const receive = async (batch) => {
      if (!active()) return;
      mergeMessages(batch);
      const messageIds = batch
        .filter(message => inbound(message) && !message.seen)
        .map(message => message._id);
      if (messageIds.length) {
        await client.put(`/chats/${chatId}/seen`, { messageIds }, { signal, timeout: READ_TIMEOUT });
      }
    };

    // Only a completed history read establishes a checkpoint. A live message
    // arriving during reconnect must not hide the gap immediately before it.
    const fetchMessages = async () => {
      const checkpoint = lastSync.current;
      let newest;
      try {
        for (let page = 1; active(); page++) {
          const { data } = await client.get(`/chats/${chatId}/messages`, {
            params: { page, limit: 100 },
            timeout: READ_TIMEOUT,
            signal,
          });
          const batch = data.messages;
          if (!batch.length) break;
          if (page === 1) newest = batch[0]._id;
          await receive(batch);
          const reachedHistory = checkpoint
            ? batch.some(message => message._id === checkpoint)
            : batch.some(message => inbound(message) && message.seen);
          if (!data.pagination.hasMore || reachedHistory) break;
        }
        if (active()) {
          if (newest) lastSync.current = newest;
          setSyncError("");
          setCheckedVersion(retryVersion);
        }
        return active();
      } catch (error) {
        if (active()) setSyncError(readError(error, "Couldn’t refresh messages."));
      }
    };

    const connectSocket = async () => {
      // Load even when the socket is unavailable. Axios also refreshes expired
      // credentials before the first socket handshake.
      await fetchMessages();
      const token = web ? null : await getItem("accessToken");
      if ((!web && !token) || !active()) return;

      let retried = false;
      socket = io(SOCKET_URL, web
        ? { withCredentials: true, transports: ["websocket"] }
        : { auth: { token }, extraHeaders: { "X-Xchango-Client": "native" } });
      socket.on("connect", () => {
        retried = false;
        socket.emit("join-chat", chatId);
      });
      socket.on("joined-chat", (data) => {
        if (data.chatId !== chatId || !active()) return;
        setDisconnected(false);
        fetchMessages();
      });
      socket.on("disconnect", () => {
        if (active()) setDisconnected(true);
      });
      socket.on("new-message", (data) => {
        if (data.chatId !== chatId || !data.message?._id) return;
        receive([data.message]).catch(error => {
          if (active()) setSyncError(readError(error, "Couldn’t mark messages as read."));
        });
      });
      socket.on("connect_error", async (error) => {
        if (!active()) return;
        setDisconnected(true);
        if (socket.active) return;
        if (web) {
          if (retried) return;
          retried = true;
          if (await fetchMessages() && active()) socket.connect();
          return;
        }
        // A denied handshake needs an explicit retry with a fresh token.
        await fetchMessages();
        const freshToken = await getItem("accessToken");
        if (active() && freshToken && freshToken !== socket.auth.token) {
          socket.auth.token = freshToken;
          socket.connect();
        } else if (active()) {
          console.error("Chat connection failed");
        }
      });
      socket.on("error", () => {
        if (active()) setSyncError("Couldn’t join the conversation.");
      });
    };

    connectSocket().catch(() => {
      if (active()) setDisconnected(true);
    });
    return () => {
      controller.abort();
      socket?.disconnect();
    };
  }, [appState, chatId, focused, mergeMessages, user._id, retryVersion]);

  // Retry refreshes history and rejoins the room. Never replay a POST on reconnect.
  useEffect(() => {
    if (!pending || checkedVersion <= pending.version) return;
    if (hasNewReply(messages, pending, user._id)) {
      setText(current => current === pending.draft ? "" : current);
    } else {
      setSendError("Check the conversation before sending again.");
    }
    setPending(null);
  }, [pending, checkedVersion, messages, user._id]);

  const sendDisabled = sending || !text.trim() || !!pending;
  const feedback = syncError || (pending ? "Delivery uncertain. Retry to check the chat."
    : disconnected ? "Connection lost. Reconnecting…" : sendError);

  const sendMessage = async () => {
    const messageText = text.trim();
    if (sendDisabled || sendingRef.current) return;

    sendingRef.current = true;
    setSending(true);
    setSendError("");
    let operationId;
    try {
      // Generate once per tap so transport retries carry the same identity.
      operationId = randomUUID();
      const { data } = await client.post(`/chats/${chatId}/messages`, {
        text: messageText, operationId,
      }, { timeout: READ_TIMEOUT });
      mergeMessages([data.message]);
      // Don't erase a new draft typed while the previous message was sending.
      setText(current => current === text ? "" : current);
    } catch (error) {
      if (operationId && isUnconfirmed(error)) {
        setPending({ operationId, draft: text, version: retryVersion });
      } else {
        setSendError(writeError(error, "the conversation", "Couldn’t send this message."));
      }
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  };

  const renderItem = ({ item }) => {
    const isMe = item.sender._id === user._id || item.sender === user._id;
    return (
      <View
        style={[
          styles.msgContainer,
          isMe ? styles.myMsgContainer : styles.otherMsgContainer,
        ]}
      >
        <View style={[styles.bubble, isMe ? styles.myBubble : styles.otherBubble]}>
          <Text style={isMe ? styles.myText : styles.otherText}>{item.text}</Text>
          <Text style={[styles.time, isMe ? styles.myTime : styles.otherTime]}>
            {new Date(item.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <ChatLayout
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={90}
    >
      <FlatList
        ref={flatListRef}
        data={messages}
        renderItem={renderItem}
        keyExtractor={(item) => item._id}
        inverted
        contentContainerStyle={styles.list}
      />

      {!!feedback && (
        <View style={styles.notice}>
          <Text accessibilityRole="alert" style={styles.feedback}>{feedback}</Text>
          <TouchableOpacity
            accessibilityRole="button"
            style={styles.retry}
            disabled={sending}
            onPress={() => {
              setSendError("");
              setRetryVersion(version => version + 1);
            }}
          >
            <Text style={styles.retryText}>Retry</Text>
          </TouchableOpacity>
        </View>
      )}
      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          accessibilityLabel="Message"
          placeholder="Type a message..."
          placeholderTextColor={colors.muted}
          value={text}
          onChangeText={setText}
        />
        <TouchableOpacity
          style={[styles.sendBtn, sendDisabled && styles.sendBtnDisabled]}
          onPress={sendMessage}
          disabled={sendDisabled}
          accessibilityState={{ busy: sending, disabled: sendDisabled }}
          accessibilityRole="button"
          accessibilityLabel="Send message"
        >
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </ChatLayout>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  list: {
    padding: 16,
  },
  msgContainer: {
    marginBottom: 12,
    flexDirection: "row",
  },
  myMsgContainer: {
    justifyContent: "flex-end",
  },
  otherMsgContainer: {
    justifyContent: "flex-start",
  },
  bubble: {
    maxWidth: "80%",
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 18,
  },
  myBubble: {
    backgroundColor: colors.primary,
    borderBottomRightRadius: 2,
  },
  otherBubble: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderBottomLeftRadius: 2,
  },
  myText: {
    color: "#fff",
    fontSize: 16,
  },
  otherText: {
    color: colors.text,
    fontSize: 16,
  },
  time: {
    fontSize: 10,
    marginTop: 5,
    alignSelf: "flex-end",
  },
  myTime: {
    color: "rgba(255,255,255,0.7)",
  },
  otherTime: {
    color: colors.muted,
  },
  notice: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
  },
  retry: { minHeight: 48, paddingHorizontal: 16, justifyContent: "center" },
  retryText: { color: colors.primaryDark, fontWeight: "700" },
  feedback: {
    flex: 1,
    color: colors.danger,
    textAlign: "center",
    padding: 10,
  },
  inputContainer: {
    flexDirection: "row",
    padding: 10,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
  },
  input: {
    minHeight: 48,
    flex: 1,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 24,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 16,
    marginRight: 10,
    color: colors.text,
  },
  sendBtn: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 22,
    backgroundColor: colors.primary,
  },
  sendBtnDisabled: {
    opacity: 0.45,
  },
  sendText: {
    color: colors.surface,
    fontWeight: "800",
    fontSize: 14,
  },
});
