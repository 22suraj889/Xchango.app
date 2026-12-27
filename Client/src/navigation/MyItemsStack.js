import React from "react";
import { createStackNavigator } from "@react-navigation/stack";
import MyItemsScreen from "../screens/Home/MyItemsScreen";
import EditItemScreen from "../screens/Home/EditItemScreen";
import { colors } from "../theme";

const Stack = createStackNavigator();

export default function MyItemsStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.text,
        headerTitleStyle: { fontWeight: "700" },
      }}
    >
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
          headerStyle: { backgroundColor: colors.primary },
          headerTintColor: colors.surface,
          headerTitleStyle: { fontWeight: "700" },
        }}
      />
    </Stack.Navigator>
  );
}
