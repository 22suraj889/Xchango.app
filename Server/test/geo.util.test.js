const assert = require("node:assert/strict");
const { afterEach, test } = require("node:test");
const axios = require("axios");
const { geocodeAddress, geoNearQuery } = require("../utils/geo.util");

const originalGet = axios.get;

afterEach(() => {
  axios.get = originalGet;
});

test("geocodeAddress reads standard geocoding results in longitude-latitude order", async () => {
  axios.get = async (_url, config) => {
    assert.equal(config.params.address, "Prayagraj, India");
    return {
      data: {
        results: [
          {
            geometry: {
              location: { lat: "25.4358", lng: "81.8463" },
            },
          },
        ],
      },
    };
  };

  assert.deepEqual(await geocodeAddress("Prayagraj, India"), {
    coordinates: [81.8463, 25.4358],
  });
});

test("geocodeAddress rejects responses without valid coordinates", async () => {
  axios.get = async () => ({ data: { results: [] } });

  assert.equal(await geocodeAddress("Unknown address"), null);
});

test("geoNearQuery sorts by distance and converts kilometres to metres", () => {
  assert.deepEqual(geoNearQuery("location", "81.8463", "25.4358", 50), {
    location: {
      $near: {
        $geometry: {
          type: "Point",
          coordinates: [81.8463, 25.4358],
        },
        $maxDistance: 50000,
      },
    },
  });
});
