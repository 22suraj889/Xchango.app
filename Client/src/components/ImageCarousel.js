import React, { useState, useRef } from "react";
import {
  View,
  Image,
  FlatList,
  TouchableOpacity,
  Text,
  StyleSheet,
  Dimensions,
} from "react-native";

const { width: SCREEN_WIDTH } = Dimensions.get("window");

/**
 * Reusable image carousel with dots indicator.
 * Props:
 *   images  — array of image URIs
 *   height  — carousel height (default 250)
 *   width   — carousel width  (default screen width)
 */
export default function ImageCarousel({ images = [], height = 250, width }) {
  const carouselWidth = width || SCREEN_WIDTH;
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef(null);

  const validImages = images.filter(Boolean);
  if (validImages.length === 0) {
    return (
      <View style={[styles.placeholder, { height, width: carouselWidth }]}>
        <Text style={styles.placeholderText}>No Image</Text>
      </View>
    );
  }

  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setActiveIndex(viewableItems[0].index ?? 0);
    }
  }).current;

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  return (
    <View style={{ width: carouselWidth, height }}>
      <FlatList
        ref={flatListRef}
        data={validImages}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(_, i) => i.toString()}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={viewabilityConfig}
        renderItem={({ item: uri }) => (
          <Image
            source={{ uri }}
            style={{
              width: carouselWidth,
              height,
              resizeMode: "contain",
              backgroundColor: "#f0f0f0",
            }}
          />
        )}
      />

      {/* Dot indicators — only show when > 1 image */}
      {validImages.length > 1 && (
        <View style={styles.dotsContainer}>
          {validImages.map((_, idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                idx === activeIndex ? styles.dotActive : styles.dotInactive,
              ]}
            />
          ))}
        </View>
      )}

      {/* Counter badge */}
      {validImages.length > 1 && (
        <View style={styles.counterBadge}>
          <Text style={styles.counterText}>
            {activeIndex + 1}/{validImages.length}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  placeholder: {
    backgroundColor: "#e0e0e0",
    justifyContent: "center",
    alignItems: "center",
  },
  placeholderText: {
    color: "#999",
    fontSize: 16,
  },
  dotsContainer: {
    position: "absolute",
    bottom: 12,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    backgroundColor: "#007AFF",
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotInactive: {
    backgroundColor: "rgba(255,255,255,0.7)",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
  },
  counterBadge: {
    position: "absolute",
    top: 10,
    right: 10,
    backgroundColor: "rgba(0,0,0,0.5)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  counterText: {
    color: "#fff",
    fontSize: 12,
    fontWeight: "600",
  },
});
