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
import { colors } from "../theme";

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
      screenOptions={{
        headerStyle: styles.header,
        headerTintColor: colors.text,
        headerTitleStyle: styles.headerTitle,
        drawerStyle: styles.drawer,
        drawerActiveTintColor: colors.primary,
        drawerActiveBackgroundColor: colors.softBlue,
        drawerInactiveTintColor: colors.muted,
        drawerLabelStyle: styles.drawerLabel,
        sceneContainerStyle: { backgroundColor: colors.background },
      }}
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
    backgroundColor: colors.surface,
  },
  drawerItems: {
    flex: 1,
  },
  logoutSection: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 10,
  },
  logoutLabel: {
    color: colors.danger,
    fontWeight: "600",
    fontSize: 15,
  },
  logoutButton: {
    marginHorizontal: 10,
  },
  drawer: {
    backgroundColor: colors.surface,
    width: 280,
  },
  drawerLabel: {
    fontSize: 15,
    fontWeight: "600",
  },
  header: {
    backgroundColor: colors.surface,
    elevation: 0,
    shadowOpacity: 0,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    color: colors.text,
    fontWeight: "700",
  },
});
