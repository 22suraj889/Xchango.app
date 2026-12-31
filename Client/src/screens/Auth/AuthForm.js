import React, { useCallback, useEffect, useRef, useState } from "react";
import { Keyboard, Platform, ScrollView, View } from "react-native";
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "../../theme";

function AndroidViewport({ children }) {
  const viewport = useRef(null);
  const { top } = useSafeAreaInsets();
  const [overlap, setOverlap] = useState(0);

  const measure = useCallback(() => {
    const keyboardY = Keyboard.metrics()?.screenY;
    if (keyboardY == null) {
      setOverlap(0);
      return;
    }
    // Window coordinates exclude the top inset. Measure inside the safe area
    // so the navigation bar and any Android keyboard resize are already excluded.
    viewport.current?.measureInWindow((x, y, width, height) => {
      if (Keyboard.metrics()?.screenY === keyboardY) {
        setOverlap(Math.max(0, y + height + top - keyboardY));
      }
    });
  }, [top]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", measure);
    const hide = Keyboard.addListener("keyboardDidHide", measure);
    return () => {
      show.remove();
      hide.remove();
    };
  }, [measure]);

  return (
    <View ref={viewport} collapsable={false} onLayout={measure} style={{ flex: 1, paddingBottom: overlap }}>
      {children}
    </View>
  );
}

const Viewport = Platform.OS === "android" ? AndroidViewport : React.Fragment;

export default function AuthForm({ children, contentContainerStyle, standalone }) {
  const form = (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Viewport>
        <ScrollView
          contentContainerStyle={contentContainerStyle}
          automaticallyAdjustKeyboardInsets
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </Viewport>
    </SafeAreaView>
  );
  // Profile completion renders directly under NavigationContainer, outside a stack.
  return standalone ? <SafeAreaProvider>{form}</SafeAreaProvider> : form;
}
