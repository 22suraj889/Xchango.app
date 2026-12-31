/**
 * Geo-location utilities for MongoDB queries.
 */

const { DISTANCE_MATRIX_GEOCODING_API_KEY, DISTANCE_MATRIX_GEOCODING_URL } = require("../config/env");
const axios = require("axios");
// Earth's radius in kilometers
const EARTH_RADIUS_KM = 6378.1;

/**
 * Convert kilometres to radians (for MongoDB $geoWithin/$centerSphere).
 */
const kmToRadians = (km) => km / EARTH_RADIUS_KM;

/**
 * Build a MongoDB $geoWithin query filter for a GeoJSON location field.
 *
 * @param {string} field - The GeoJSON field name (e.g. "location")
 * @param {number} lng - Longitude
 * @param {number} lat - Latitude
 * @param {number} maxDistanceKm - Maximum distance in km
 */
const geoWithinQuery = (field, lng, lat, maxDistanceKm) => {
  return {
    [field]: {
      $geoWithin: {
        $centerSphere: [
          [parseFloat(lng), parseFloat(lat)],
          kmToRadians(maxDistanceKm),
        ],
      },
    },
  };
};

const geoNearQuery = (field, lng, lat, maxDistanceKm) => ({
  [field]: {
    $near: {
      $geometry: {
        type: "Point",
        coordinates: [Number(lng), Number(lat)],
      },
      $maxDistance: maxDistanceKm * 1000,
    },
  },
});

const buildFullAddress = ({houseNumber, building, landmark, city, state, pincode, country}) => {
  return `${houseNumber}, ${building}, ${landmark}, ${city}, ${state}, ${pincode}, ${country}`;
}

const geocodeAddress = async (address) => {
  try {
    const baseUrl = DISTANCE_MATRIX_GEOCODING_URL.replace(/\/$/, "");
    const response = await axios.get(`${baseUrl}/json`, {
      timeout: 5000,
      maxRedirects: 0,
      params: {
        address,
        key: DISTANCE_MATRIX_GEOCODING_API_KEY,
      },
    });
    const result = response.data?.results?.[0] ?? response.data?.result?.[0];
    const location = result?.geometry?.location;

    if (location?.lng == null || location?.lat == null) {
      console.warn("Geocoding returned no coordinates for the supplied address.");
      return null;
    }

    const longitude = Number(location.lng);
    const latitude = Number(location.lat);
    if (
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude) ||
      Math.abs(longitude) > 180 ||
      Math.abs(latitude) > 90
    ) {
      console.warn("Geocoding returned invalid coordinates for the supplied address.");
      return null;
    }

    return { coordinates: [longitude, latitude] };
  } catch (error) {
    console.error("Geocoding failed.");
    return null;
  }
}
module.exports = {
  kmToRadians,
  geoWithinQuery,
  geoNearQuery,
  buildFullAddress,
  geocodeAddress,
};
