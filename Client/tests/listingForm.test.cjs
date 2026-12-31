const { test } = require("node:test");
const assert = require("node:assert/strict");
const { prepareListing } = require("../src/utils/listingForm");

const form = {
  name: " Bike ", description: " Used ", worth: "0", images: ["photo"],
  phone: " 0123456789 ", houseNumber: " 5 ", building: " A ", landmark: " ",
  city: " Delhi ", state: " Delhi ", pincode: " 012345 ", isForExchange: false,
};

test("listing submission normalizes only editable fields and keeps zero and false", () => {
  assert.deepEqual(prepareListing({ ...form, _id: "id", owner: "owner" }), {
    errors: {},
    payload: {
      name: "Bike", description: "Used", worth: 0, images: ["photo"],
      phone: "0123456789", houseNumber: "5", building: "A", landmark: "",
      city: "Delhi", state: "Delhi", pincode: "012345", isForExchange: false,
    },
  });
});

test("all required listing fields report errors together and prevent submission", () => {
  assert.deepEqual(prepareListing({
    ...form, name: " ", worth: "", images: [], city: "", state: "", pincode: " ", phone: "",
  }), {
    errors: {
      name: "Item name is required", worth: "Enter a valid item worth in rupees",
      images: "At least one photo is required", city: "City is required",
      state: "State is required", pincode: "Pincode is required", phone: "Phone number is required",
    },
  });
});

test("invalid worth is rejected and valid decimal worth and five photos are preserved", () => {
  for (const worth of [" ", "-1", "Infinity", "text"]) {
    assert.deepEqual(prepareListing({ ...form, worth }), {
      errors: { worth: "Enter a valid item worth in rupees" },
    });
  }
  const images = ["1", "2", "3", "4", "5"];
  const { payload } = prepareListing({ ...form, worth: "12.50", images });
  assert.equal(payload.worth, 12.5);
  assert.deepEqual(payload.images, images);
});
