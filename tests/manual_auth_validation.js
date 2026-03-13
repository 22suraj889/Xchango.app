
const mongoose = require("mongoose");
const User = require("../Server/modules/auth/auth.model");

async function run() {
  console.log("--- Testing User Model Validation ---");

  // 1. Test standard user (missing address) -> Should Fail
  const user1 = new User({
    username: "user1",
    email: "user1@example.com",
    password: "password123",
    phone: "1234567890",
  });
  
  try {
    await user1.validate();
    console.log("❌ Test 1 Failed: Standard user validation SUCCEEDED but should have FAILED (missing address).");
  } catch (err) {
    if (err.errors.houseNumber && err.errors.city) {
        console.log("✅ Test 1 Passed: Standard user validation failed as expected (missing address).");
    } else {
        console.log("❌ Test 1 Failed: Validation failed but not for the expected reasons.", err.message);
    }
  }

  // 2. Test standard user (with address) -> Should Pass
  const user2 = new User({
    username: "user2",
    email: "user2@example.com",
    password: "password123",
    phone: "1234567891",
    houseNumber: "123",
    building: "Sunshine Apts",
    city: "New York",
    state: "NY",
    pincode: "10001",
    country: "USA",
  });

  try {
    await user2.validate();
    console.log("✅ Test 2 Passed: Standard user with address validated successfully.");
  } catch (err) {
    console.log("❌ Test 2 Failed: Standard user with address FAILED validation.", err.message);
  }

  // 3. Test Google user (missing address) -> Should Pass
  const user3 = new User({
    username: "google_user",
    email: "google@example.com",
    googleId: "google_123",
    phone: "1234567892", // Phone is still required by schema
  });

  try {
    await user3.validate();
    console.log("✅ Test 3 Passed: Google user without address validated successfully.");
  } catch (err) {
    console.log("❌ Test 3 Failed: Google user without address FAILED validation.", err.message);
  }

  console.log("--- Test Complete ---");
  process.exit(0);
}

run();
