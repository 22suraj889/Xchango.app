import { Platform } from "react-native";

// Detect if running on web (Expo generic web support)
export const isWeb = Platform.OS === "web";
