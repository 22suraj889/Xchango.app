import React, { useContext } from "react";
import {
  createDrawerNavigator,
  DrawerContentScrollView,
  DrawerItemList,
  DrawerItem,
} from "@react-navigation/drawer";
import { View, StyleSheet } from "react-native";
import HomeStack from "./HomeStack";
import MyItemsStack from "./MyItemsStack";
import ChatStack from "./ChatStack";
import ExchangesListScreen from "../screens/Exchanges/ExchangesListScreen";
import ProfileScreen from "../screens/Profile/ProfileScreen";
import { AuthContext } from "../context/AuthContext";

const Drawer = createDrawerNavigator();

function CustomDrawerContent(props) {
  const { logout } = useContext(AuthContext);

  return (
    <DrawerContentScrollView {...props} contentContainerStyle={styles.drawerContainer}>
      <View style={styles.drawerItems}>
        <DrawerItemList {...props} />
      </View>
      <View style={styles.logoutSection}>
        <DrawerItem
          label="Logout"
          onPress={logout}
          labelStyle={styles.logoutLabel}
          style={styles.logoutButton}
        />
      </View>
    </DrawerContentScrollView>
  );
}

export default function AppDrawer() {
  return (
    <Drawer.Navigator
      initialRouteName="Home"
      drawerContent={(props) => <CustomDrawerContent {...props} />}
    >
      <Drawer.Screen name="Home" component={HomeStack} />
      <Drawer.Screen name="My Items" component={MyItemsStack} />
      <Drawer.Screen name="Exchanges" component={ExchangesListScreen} />
      <Drawer.Screen name="Chats" component={ChatStack} />
      <Drawer.Screen name="Profile" component={ProfileScreen} />
    </Drawer.Navigator>
  );
}

const styles = StyleSheet.create({
  drawerContainer: {
    flex: 1,
    justifyContent: "space-between",
  },
  drawerItems: {
    flex: 1,
  },
  logoutSection: {
    borderTopWidth: 1,
    borderTopColor: "#ddd",
    paddingVertical: 10,
  },
  logoutLabel: {
    color: "#FF3B30",
    fontWeight: "600",
    fontSize: 15,
  },
  logoutButton: {
    marginHorizontal: 10,
  },
});
