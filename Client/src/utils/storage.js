import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const isWeb = Platform.OS === "web";

// Retire persistent web sessions. Existing users sign in again in this tab.
if (isWeb && typeof window !== "undefined") {
  try {
    window.localStorage.removeItem("accessToken");
    window.localStorage.removeItem("refreshToken");
  } catch {
    console.warn("Legacy browser storage unavailable");
  }
}

export const setItem = async (key, value) => {
  if (isWeb) window.sessionStorage.setItem(key, value);
  else await SecureStore.setItemAsync(key, value);
};

export const getItem = async (key) => {
  if (isWeb) return window.sessionStorage.getItem(key);
  return SecureStore.getItemAsync(key);
};

export const deleteItem = async (key) => {
  if (isWeb) window.sessionStorage.removeItem(key);
  else await SecureStore.deleteItemAsync(key);
};
