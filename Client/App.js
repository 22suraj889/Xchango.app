import "react-native-gesture-handler"; // MUST BE AT TOP
import React, { useContext, useEffect } from "react";
import { View, ActivityIndicator, Platform } from "react-native";
import { NavigationContainer } from "@react-navigation/native";
import { AuthProvider, AuthContext } from "./src/context/AuthContext";
import AuthStack from "./src/navigation/AuthStack";
import AppDrawer from "./src/navigation/AppDrawer";
import CompleteProfileScreen from "./src/screens/Auth/CompleteProfileScreen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { colors } from "./src/theme";

const AppNav = () => {
  const { isLoading, user, needsProfileCompletion } = useContext(AuthContext);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <NavigationContainer>
        <AuthStack />
      </NavigationContainer>
    );
  }

  if (needsProfileCompletion()) {
    return (
      <NavigationContainer>
        <CompleteProfileScreen />
      </NavigationContainer>
    );
  }

  return (
    <NavigationContainer>
      <AppDrawer />
    </NavigationContainer>
  );
};

export default function App() {
  useEffect(() => {
    if (Platform.OS === "web") {
      const style = document.createElement("style");
      style.textContent = `
        body {
          overflow-y: auto !important;
        }
        #root {
          height: 100vh;
        }
      `;
      document.head.appendChild(style);
    }
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <AuthProvider>
        <AppNav />
      </AuthProvider>
    </GestureHandlerRootView>
  );
}
