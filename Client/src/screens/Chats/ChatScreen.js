import React, { useState, useEffect, useContext, useRef } from "react";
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
import * as SecureStore from "expo-secure-store";
import client from "../../api/client";
import { AuthContext } from "../../context/AuthContext";

// Replace with your machine's IP
const SOCKET_URL = "http://10.0.2.2:5000";

export default function ChatScreen({ route, navigation }) {
  const { chatId, name } = route.params;
  const { user } = useContext(AuthContext);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState("");
  const socketRef = useRef(null);
  const flatListRef = useRef(null);

  useEffect(() => {
    navigation.setOptions({ title: name });
    setupSocket();
    fetchMessages();

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect();
      }
    };
  }, []);

  const setupSocket = async () => {
    const token = await SecureStore.getItemAsync("accessToken");

    socketRef.current = io(SOCKET_URL, {
      auth: { token },
      transports: ["websocket"],
    });

    socketRef.current.on("connect", () => {
      console.log("Socket connected");
      socketRef.current.emit("join-chat", chatId);
    });

    socketRef.current.on("new-message", (data) => {
      if (data.chatId === chatId) {
        setMessages((prev) => [data.message, ...prev]);
      }
    });

    socketRef.current.on("messages-seen", (data) => {
      if (data.chatId === chatId && data.seenBy !== user._id) {
        // Mark locally as seen (visual update could be added here)
      }
    });
  };

  const fetchMessages = async () => {
    try {
      const { data } = await client.get(`/chats/${chatId}/messages`);
      setMessages(data.messages);
      // Mark as seen
      client.put(`/chats/${chatId}/seen`);
    } catch (error) {
      console.log("Error fetching messages:", error);
    }
  };

  const sendMessage = async () => {
    if (!text.trim()) return;

    // Optimistic UI update (optional, but good for UX)
    // socket.emit('send-message', { chatId, text }); // We can use socket or REST
    // Using REST ensures persistence + socket broadcast from server
    try {
      await client.post(`/chats/${chatId}/messages`, { text });
      setText("");
    } catch (error) {
      console.log("Send failed:", error);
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
        keyExtractor={(item) => item._id || Math.random().toString()}
        inverted
        contentContainerStyle={styles.list}
      />

      <View style={styles.inputContainer}>
        <TextInput
          style={styles.input}
          placeholder="Type a message..."
          value={text}
          onChangeText={setText}
        />
        <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}>
          <Text style={styles.sendText}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F2F2F7",
  },
  list: {
    padding: 10,
  },
  msgContainer: {
    marginBottom: 10,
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
    padding: 10,
    borderRadius: 15,
  },
  myBubble: {
    backgroundColor: "#007AFF",
    borderBottomRightRadius: 2,
  },
  otherBubble: {
    backgroundColor: "#E5E5EA",
    borderBottomLeftRadius: 2,
  },
  myText: {
    color: "#fff",
    fontSize: 16,
  },
  otherText: {
    color: "#000",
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
    color: "#888",
  },
  inputContainer: {
    flexDirection: "row",
    padding: 10,
    backgroundColor: "#fff",
    borderTopWidth: 1,
    borderTopColor: "#ddd",
  },
  input: {
    flex: 1,
    backgroundColor: "#f0f0f0",
    borderRadius: 20,
    paddingHorizontal: 15,
    paddingVertical: 10,
    fontSize: 16,
    marginRight: 10,
  },
  sendBtn: {
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  sendText: {
    color: "#007AFF",
    fontWeight: "bold",
    fontSize: 16,
  },
});
