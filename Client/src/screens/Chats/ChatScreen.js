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
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import io from "socket.io-client";
import client, { API_BASE_URL } from "../../api/client";
import { AuthContext } from "../../context/AuthContext";
import { colors } from "../../theme";
import { getItem } from "../../utils/storage";

const SOCKET_URL = API_BASE_URL.replace(/\/api\/?$/, "");

export default function ChatScreen({ route, navigation }) {
  const { chatId, name } = route.params;
  const { user } = useContext(AuthContext);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const flatListRef = useRef(null);

  const addMessage = useCallback((message) => {
    if (!message?._id) return;

    setMessages((current) =>
      current.some((existing) => existing._id === message._id)
        ? current
        : [message, ...current]
    );
  }, []);

  const fetchMessages = useCallback(async () => {
    try {
      const { data } = await client.get(`/chats/${chatId}/messages`);
      setMessages((current) => {
        const messagesById = new Map();
        [...data.messages, ...current].forEach((message) => {
          messagesById.set(message._id, message);
        });
        return [...messagesById.values()].sort(
          (left, right) =>
            new Date(right.createdAt).getTime() -
            new Date(left.createdAt).getTime()
        );
      });
      await client.put(`/chats/${chatId}/seen`);
    } catch (error) {
      console.error("Error fetching messages:", error);
    }
  }, [chatId]);

  useEffect(() => {
    navigation.setOptions({ title: name });
    let isActive = true;
    let socket;

    const connectSocket = async () => {
      try {
        const token = await getItem("accessToken");
        if (!token) {
          console.error("Cannot connect to chat: access token is missing.");
          return;
        }
        if (!isActive) return;

        socket = io(SOCKET_URL, { auth: { token } });
        socket.on("connect", () => {
          socket.emit("join-chat", chatId);
        });
        socket.on("new-message", (data) => {
          if (data.chatId === chatId && isActive) {
            addMessage(data.message);
          }
        });
        socket.on("connect_error", (error) => {
          console.error("Chat connection failed:", error.message);
        });
        socket.on("error", (error) => {
          console.error("Chat socket error:", error.message);
        });
      } catch (error) {
        console.error("Failed to initialize chat connection:", error);
      }
    };

    connectSocket();
    fetchMessages();

    return () => {
      isActive = false;
      socket?.disconnect();
    };
  }, [addMessage, chatId, fetchMessages, name, navigation]);

  const sendMessage = async () => {
    const messageText = text.trim();
    if (!messageText) return;

    setText("");
    try {
      const { data } = await client.post(`/chats/${chatId}/messages`, {
        text: messageText,
      });
      addMessage(data.message);
    } catch (error) {
      setText(messageText);
      console.error("Send failed:", error);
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
    <KeyboardAvoidingView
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

      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder="Type a message..."
          placeholderTextColor={colors.muted}
          value={text}
          onChangeText={setText}
        />
        <TouchableOpacity
          style={[styles.sendBtn, !text.trim() && styles.sendBtnDisabled]}
          onPress={sendMessage}
          disabled={!text.trim()}
          accessibilityRole="button"
          accessibilityLabel="Send message"
        >
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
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
