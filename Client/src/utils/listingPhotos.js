const MAX_EDGE = 1600;

function revokeBlob(uri) {
  if (uri?.startsWith("blob:")) URL.revokeObjectURL(uri);
}

async function compressPhoto({ uri, width, height }, manipulator) {
  if (!uri || !(width > 0 && height > 0)) throw new Error("Invalid photo");
  const context = manipulator.manipulate(uri);
  let image;
  try {
    if (Math.max(width, height) > MAX_EDGE) {
      // Specify only the longest side so Expo preserves the aspect ratio.
      context.resize(width >= height ? { width: MAX_EDGE } : { height: MAX_EDGE });
    }
    image = await context.renderAsync();
    const saved = await image.saveAsync({ format: "jpeg", compress: 0.8, base64: true });
    revokeBlob(saved.uri);
    if (!saved.base64) throw new Error("Could not encode photo");
    return `data:image/jpeg;base64,${saved.base64}`;
  } finally {
    revokeBlob(image?.uri);
    image?.release();
    context.release();
  }
}

async function compressPhotos(assets, remaining, manipulator) {
  const photos = [];
  try {
    // The web picker ignores selectionLimit. Decode one photo at a time.
    for (const asset of assets.slice(0, remaining)) {
      photos.push(await compressPhoto(asset, manipulator));
    }
    return photos;
  } finally {
    for (const asset of assets) revokeBlob(asset.uri);
  }
}

module.exports = { compressPhotos };
