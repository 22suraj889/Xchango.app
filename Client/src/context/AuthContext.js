import React, { createContext, useState, useEffect } from "react";
import { getItem } from "../utils/storage";
import client, { startSession, endSession, onSessionEnd, clearSession } from "../api/client";

export const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  // Check for logged-in user on app launch
  useEffect(() => {
    const loadUser = async () => {
      try {
        const accessToken = await getItem("accessToken");
        const refreshToken = await getItem("refreshToken");

        if (accessToken && refreshToken) {
          // Verify token by fetching profile
          const { data } = await client.get("/users/me");
          if (data.success) {
            setUser(data.user);
          }
        }
      } catch (error) {
        if (error.response?.status === 401) await clearSession();
        console.warn("Failed to load user");
      } finally {
        setIsLoading(false);
      }
    };

    const unsubscribe = onSessionEnd(() => setUser(null));
    loadUser();
    return unsubscribe;
  }, []);

  const login = async (email, password) => {
    try {
      const { data } = await client.post("/auth/login", { email, password });
      if (data.success) {
        await startSession(data);
        setUser(data.user);
        return { success: true };
      }
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || "Login failed",
      };
    }
  };

  const signup = async (userData) => {
    try {
      const { data } = await client.post("/auth/signup", userData);
      if (data.success) {
        await startSession(data);
        setUser(data.user);
        return { success: true };
      }
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || "Signup failed",
      };
    }
  };

  const googleLogin = async (idToken) => {
    try {
      const { data } = await client.post("/auth/google", { idToken });
      if (data.success) {
        await startSession(data);
        setUser(data.user);
        return { success: true };
      }
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || "Google login failed",
      };
    }
  };

  const completeProfile = async (addressData) => {
    try {
      const { data } = await client.put("/users/complete-profile", addressData);
      if (data.success) {
        setUser(data.user);
        return { success: true };
      }
    } catch (error) {
      return {
        success: false,
        error: error.response?.data?.error || "Failed to save profile",
      };
    }
  };

  const logout = endSession;

  const updateUser = (userData) => {
    setUser((prev) => prev && ({ ...prev, ...userData }));
  };

  /**
   * Check if logged-in user needs to complete their profile.
   * Google users created without address/phone will need completion.
   */
  const needsProfileCompletion = () => {
    if (!user) return false;
    if (!user.phone || (user.googleId && user.phoneVerified !== true)) return true;
    // Check if location is default [0, 0]
    const coords = user.location?.coordinates;
    if (!coords) return true;
    return coords[0] === 0 && coords[1] === 0;
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        login,
        signup,
        googleLogin,
        completeProfile,
        logout,
        updateUser,
        needsProfileCompletion,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
