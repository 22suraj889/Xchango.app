
const mongoose = require("mongoose");
const User = require("../modules/auth/auth.model");

async function run() {
  console.log("--- Testing User Geolocation Storage ---");

  // 1. Test user with coordinates -> Should store correctly
  const user1 = new User({
    username: "geo_user",
    email: "geo@example.com",
    password: "password123",
    phone: "9876543210",
    houseNumber: "123",
    building: "Tech Park",
    city: "Bangalore",
    state: "KA",
    pincode: "560100",
    location: {
      type: "Point",
      coordinates: [77.5946, 12.9716], // [longitude, latitude]
    },
  });

  try {
    await user1.validate();
    console.log("✅ Test 1 Passed: User with valid coordinates validated successfully.");
    console.log("   Stored Location:", JSON.stringify(user1.location));
  } catch (err) {
    console.log("❌ Test 1 Failed: User with valid coordinates FAILED validation.", err.message);
  }

  // 2. Test user without coordinates -> Should use default [0,0]
  const user2 = new User({
    username: "no_geo_user",
    email: "nogeo@example.com",
    password: "password123",
    phone: "9876543211",
    houseNumber: "124",
    building: "Tech Park 2",
    city: "Bangalore",
    state: "KA",
    pincode: "560100",
  });

  try {
    await user2.validate();
    console.log("✅ Test 2 Passed: User without coordinates validated property (uses default).");
    console.log("   Stored Location:", JSON.stringify(user2.location));
  } catch (err) {
    console.log("❌ Test 2 Failed: User without coordinates FAILED validation.", err.message);
  }

  console.log("--- Test Complete ---");
  process.exit(0);
}

run();
