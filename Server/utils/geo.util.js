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
 * Convert kilometres to metres (for MongoDB $nearSphere/$maxDistance).
 */
const kmToMeters = (km) => km * 1000;

/**
 * Build a MongoDB $nearSphere query filter for a GeoJSON location field.
 *
 * @param {string} field - The GeoJSON field name (e.g. "location")
 * @param {number} lng - Longitude
 * @param {number} lat - Latitude
 * @param {number} maxDistanceKm - Maximum distance in km
 */
const nearSphereQuery = (field, lng, lat, maxDistanceKm) => {
  return {
    [field]: {
      $nearSphere: {
        $geometry: {
          type: "Point",
          coordinates: [parseFloat(lng), parseFloat(lat)],
        },
        $maxDistance: kmToMeters(maxDistanceKm),
      },
    },
  };
};

const buildFullAddress = ({houseNumber, building, landmark, city, state, pincode, country}) => {
  return `${houseNumber}, ${building}, ${landmark}, ${city}, ${state}, ${pincode}, ${country}`;
}

const geocodeAddress = async (address) => {
  try {
    const response = await axios.get(`${DISTANCE_MATRIX_GEOCODING_URL}/json?address=${address}&key=${DISTANCE_MATRIX_GEOCODING_API_KEY}`);
    console.log("Geocoding response:", response.data);
    const location = response?.data?.result[0]?.geometry?.location;
    console.log(`Location: ${location?.lng}, ${location?.lat}`);
    return {coordinates: [location?.lng, location?.lat]};
  } catch (error) {
    console.error("Geocoding error:", error);
    return null;
  }
}
module.exports = { kmToRadians, kmToMeters, nearSphereQuery, buildFullAddress, geocodeAddress, buildFullAddress };
