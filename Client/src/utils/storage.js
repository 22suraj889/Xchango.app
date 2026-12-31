import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

const isWeb = Platform.OS === "web";

// Browser credentials now live only in HttpOnly cookies. Remove both legacy formats.
if (isWeb && typeof window !== "undefined") {
  for (const store of ["localStorage", "sessionStorage"]) {
    try {
      window[store].removeItem("accessToken");
      window[store].removeItem("refreshToken");
    } catch {
      console.warn("Legacy browser storage unavailable");
    }
  }
}

export const setItem = async (key, value) => {
  if (!isWeb) await SecureStore.setItemAsync(key, value);
};

export const getItem = async (key) => {
  if (isWeb) return null;
  return SecureStore.getItemAsync(key);
};

export const deleteItem = async (key) => {
  if (!isWeb) await SecureStore.deleteItemAsync(key);
};
