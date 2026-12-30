import { useState } from "react";
import { ImageManipulator } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { compressPhotos } from "./listingPhotos";

export const MAX_IMAGES = 5;

export default function useListingPhotos(initial = []) {
  const [images, setImages] = useState(initial);
  const [processing, setProcessing] = useState(false);
  const [photoError, setPhotoError] = useState("");

  const pickImages = async () => {
    const remaining = MAX_IMAGES - images.length;
    if (processing || remaining <= 0) return;
    setPhotoError("");
    try {
      // The system photo picker gives access to selected files only.
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
        quality: 1,
      });
      // Some browsers never resolve the picker on cancellation.
      if (result.canceled || !result.assets?.length) return;
      setProcessing(true);
      const added = await compressPhotos(result.assets, remaining, ImageManipulator);
      setImages((current) => [...current, ...added].slice(0, MAX_IMAGES));
    } catch {
      setPhotoError("Could not add the selected photos. Please try again.");
    } finally {
      setProcessing(false);
    }
  };

  const removeImage = (index) => {
    setImages((current) => current.filter((_, i) => i !== index));
  };

  return { images, pickImages, removeImage, processing, photoError };
}
