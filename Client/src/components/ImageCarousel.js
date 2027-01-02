import React, { useState, useRef } from "react";
import {
  View,
  Image,
  FlatList,
  TouchableOpacity,
  Text,
  StyleSheet,
} from "react-native";
import { colors } from "../theme";

/**
 * Reusable image carousel with dots indicator.
 * Props:
 *   images  — array of image URIs
 *   height  — carousel height (default 250)
 *   width   — optional fixed carousel width
 */
export default function ImageCarousel({
  images = [],
  height = 250,
  width,
  showControls = true,
}) {
  const [containerWidth, setContainerWidth] = useState(0);
  const carouselWidth = width || containerWidth;
  const carouselStyleWidth = width || "100%";
  const [activeIndex, setActiveIndex] = useState(0);
  const flatListRef = useRef(null);

  const validImages = images.filter(Boolean);
  const onViewableItemsChanged = useRef(({ viewableItems }) => {
    if (viewableItems.length > 0) {
      setActiveIndex(viewableItems[0].index ?? 0);
    }
  }).current;

  const viewabilityConfig = useRef({ viewAreaCoveragePercentThreshold: 50 }).current;

  if (validImages.length === 0) {
    return (
      <View style={[styles.placeholder, { height, width: carouselStyleWidth }]}>
        <Text style={styles.placeholderText}>No Image</Text>
      </View>
    );
  }

  const scrollToImage = (index) => {
    setActiveIndex(index);
    flatListRef.current?.scrollToOffset({
      offset: index * carouselWidth,
      animated: true,
    });
  };

  return (
    <View
      style={{ width: carouselStyleWidth, height }}
      onLayout={({ nativeEvent }) => {
        if (!width && nativeEvent.layout.width !== containerWidth) {
          setContainerWidth(nativeEvent.layout.width);
        }
      }}
    >
      {carouselWidth > 0 && (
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
                backgroundColor: colors.background,
              }}
            />
          )}
        />
      )}

      {/* Dot indicators — only show when > 1 image */}
      {showControls && carouselWidth > 0 && validImages.length > 1 && (
        <View style={styles.dotsContainer}>
          {validImages.map((_, idx) => (
            <TouchableOpacity
              key={idx}
              onPress={() => scrollToImage(idx)}
              style={styles.dotButton}
              accessibilityRole="button"
              accessibilityLabel={`Show image ${idx + 1}`}
              accessibilityState={{ selected: idx === activeIndex }}
            >
              <View
                style={[
                  styles.dot,
                  idx === activeIndex ? styles.dotActive : styles.dotInactive,
                ]}
              />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {showControls && carouselWidth > 0 && validImages.length > 1 && (
        <>
          <TouchableOpacity
            style={[styles.navigationButton, styles.previousButton]}
            onPress={() =>
              scrollToImage((activeIndex - 1 + validImages.length) % validImages.length)
            }
            accessibilityRole="button"
            accessibilityLabel="Previous image"
          >
            <Text style={styles.navigationText}>‹</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.navigationButton, styles.nextButton]}
            onPress={() => scrollToImage((activeIndex + 1) % validImages.length)}
            accessibilityRole="button"
            accessibilityLabel="Next image"
          >
            <Text style={styles.navigationText}>›</Text>
          </TouchableOpacity>
        </>
      )}

      {/* Counter badge */}
      {carouselWidth > 0 && validImages.length > 1 && (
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
    backgroundColor: colors.border,
    justifyContent: "center",
    alignItems: "center",
  },
  placeholderText: {
    color: colors.muted,
    fontSize: 16,
  },
  dotsContainer: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
  },
  dotButton: {
    width: 48,
    height: 48,
    flexShrink: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  dotActive: {
    backgroundColor: colors.primary,
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  dotInactive: {
    backgroundColor: "rgba(255,255,255,0.7)",
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.15)",
  },
  navigationButton: {
    position: "absolute",
    top: "50%",
    width: 48,
    height: 48,
    marginTop: -24,
    borderRadius: 24,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
  },
  previousButton: {
    left: 12,
  },
  nextButton: {
    right: 12,
  },
  navigationText: {
    color: "#fff",
    fontSize: 30,
    lineHeight: 34,
    textAlign: "center",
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
