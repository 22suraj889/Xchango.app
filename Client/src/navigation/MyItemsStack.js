import React from "react";
import { createStackNavigator } from "@react-navigation/stack";
import MyItemsScreen from "../screens/Home/MyItemsScreen";
import EditItemScreen from "../screens/Home/EditItemScreen";

const Stack = createStackNavigator();

export default function MyItemsStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="MyItemsList"
        component={MyItemsScreen}
        options={{ headerShown: false }}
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
