import React, { useState, useEffect, useContext } from "react";
import {
  View,
  Text,
  Image,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Button,
  Alert,
  Modal,
  FlatList,
  TouchableOpacity,
} from "react-native";
import client from "../../api/client";
import { AuthContext } from "../../context/AuthContext";

export default function ItemDetailsScreen({ route, navigation }) {
  const { itemId } = route.params;
  const [item, setItem] = useState(null);
  const [loading, setLoading] = useState(true);
  const [myItems, setMyItems] = useState([]);
  const [modalVisible, setModalVisible] = useState(false);
  const { user } = useContext(AuthContext);

  useEffect(() => {
    fetchItemDetails();
    fetchMyItems();
  }, []);

  const fetchItemDetails = async () => {
    try {
      const { data } = await client.get(`/items/${itemId}`);
      setItem(data.item);
    } catch (error) {
      Alert.alert("Error", "Failed to load item details");
      navigation.goBack();
    } finally {
      setLoading(false);
    }
  };

  const fetchMyItems = async () => {
    try {
      // Temporary: using the generic search to find my items
      // In a real app, you'd have a specific /users/me/items endpoint
      const { data } = await client.get("/items?limit=100");
      const mine = data.items.filter((i) => i.owner._id === user._id);
      setMyItems(mine);
    } catch (error) {
      console.log("Error fetching my items");
    }
  };

  const handleExchangeRequest = async (offeredItemId) => {
    try {
      const { data } = await client.post("/exchanges/request", {
        requestedItemId: item._id,
        offeredItemId: offeredItemId,
      });
      if (data.success) {
        Alert.alert("Success", "Exchange request sent!");
        setModalVisible(false);
      }
    } catch (error) {
      Alert.alert(
        "Error",
        error.response?.data?.error || "Failed to send request"
      );
    }
  };

  if (loading) return <ActivityIndicator style={{ flex: 1 }} />;

  return (
    <ScrollView style={styles.container}>
      <Image
        source={{
          uri: item.images[0] || "https://via.placeholder.com/300",
        }}
        style={styles.image}
      />
      <View style={styles.info}>
        <Text style={styles.title}>{item.name}</Text>
        <Text style={styles.price}>Worth: ${item.worth}</Text>
        <Text style={styles.owner}>Posted by: {item.owner.username}</Text>
        <Text style={styles.description}>{item.description}</Text>
        <Text style={styles.address}>Location: {item.address}</Text>

        {user._id !== item.owner._id && (
          <View style={styles.btnContainer}>
            <Button
              title="Request Exchange"
              onPress={() => setModalVisible(true)}
              color="#007AFF"
            />
          </View>
        )}
      </View>

      <Modal
        visible={modalVisible}
        animationType="slide"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalContainer}>
          <Text style={styles.modalTitle}>Select Item to Offer</Text>
          {myItems.length === 0 ? (
            <Text style={{ textAlign: "center", marginTop: 20 }}>
              You have no items to trade. Add items first!
            </Text>
          ) : (
            <FlatList
              data={myItems}
              keyExtractor={(i) => i._id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.offerCard}
                  onPress={() => handleExchangeRequest(item._id)}
                >
                  <Text style={styles.offerName}>{item.name}</Text>
                  <Text>${item.worth}</Text>
                </TouchableOpacity>
              )}
            />
          )}
          <Button
            title="Cancel"
            color="red"
            onPress={() => setModalVisible(false)}
          />
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
  },
  image: {
    width: "100%",
    height: 300,
    resizeMode: "cover",
  },
  info: {
    padding: 20,
  },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    marginBottom: 5,
  },
  price: {
    fontSize: 18,
    color: "#28a745",
    fontWeight: "bold",
    marginBottom: 10,
  },
  owner: {
    fontSize: 16,
    color: "#666",
    marginBottom: 15,
    fontStyle: "italic",
  },
  description: {
    fontSize: 16,
    lineHeight: 24,
    marginBottom: 20,
  },
  address: {
    fontSize: 14,
    color: "#888",
    marginBottom: 30,
  },
  btnContainer: {
    marginTop: 10,
  },
  modalContainer: {
    flex: 1,
    padding: 20,
    marginTop: 50,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 20,
    textAlign: "center",
  },
  offerCard: {
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: "#eee",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  offerName: {
    fontSize: 18,
  },
});
