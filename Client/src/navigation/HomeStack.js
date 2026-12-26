import React from "react";
import { createStackNavigator } from "@react-navigation/stack";
import HomeScreen from "../screens/Home/HomeScreen";
import ItemDetailsScreen from "../screens/Home/ItemDetailsScreen";
import AddItemScreen from "../screens/Home/AddItemScreen";
import EditItemScreen from "../screens/Home/EditItemScreen";

const Stack = createStackNavigator();

export default function HomeStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="Feed"
        component={HomeScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen name="ItemDetails" component={ItemDetailsScreen} />
      <Stack.Screen
        name="AddItem"
        component={AddItemScreen}
        options={{
          title: "Add Item",
          headerStyle: { backgroundColor: "#007AFF" },
          headerTintColor: "#fff",
          headerTitleStyle: { fontWeight: "700" },
        }}
      />
      <Stack.Screen
        name="EditItem"
        component={EditItemScreen}
        options={{
          title: "Edit Item",
          headerStyle: { backgroundColor: "#007AFF" },
          headerTintColor: "#fff",
          headerTitleStyle: { fontWeight: "700" },
        }}
      />
    </Stack.Navigator>
  );
}
