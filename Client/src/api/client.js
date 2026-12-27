import axios from "axios";
import { getItem, setItem, deleteItem } from "../utils/storage";

// Use 10.0.2.2 for Android Emulator, or your machine's local IP for physical device
// For Web, we can use localhost if running on same machine
import { Platform } from "react-native";
export const API_BASE_URL =
  Platform.OS === "web" ? "http://localhost:5000/api" : "http://10.0.2.2:5000/api";

const client = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    "Content-Type": "application/json",
  },
});

// Add token to requests
client.interceptors.request.use(
  async (config) => {
    const token = await getItem("accessToken");
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401 (Token Expired) - Simple refresh logic
client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    // effective way to detect token expiration
    if (
      error.response?.status === 401 &&
      error.response?.data?.code === "TOKEN_EXPIRED" &&
      !originalRequest._retry
    ) {
      originalRequest._retry = true;

      try {
        const refreshToken = await getItem("refreshToken");
        if (!refreshToken) {
          // No refresh token, logout logic should trigger (e.g. via event or context)
          return Promise.reject(error);
        }

        const { data } = await axios.post(`${API_BASE_URL}/auth/refresh`, {
          refreshToken,
        });

        const { accessToken, refreshToken: newRefreshToken } = data;

        await setItem("accessToken", accessToken);
        if (newRefreshToken) {
          await setItem("refreshToken", newRefreshToken);
        }

        originalRequest.headers.Authorization = `Bearer ${accessToken}`;
        return client(originalRequest);
      } catch (refreshError) {
        // Refresh failed - logout user
        await deleteItem("accessToken");
        await deleteItem("refreshToken");
        // You might emit an event here to redirect to login
        return Promise.reject(refreshError);
      }
    }

    return Promise.reject(error);
  }
);

export default client;
