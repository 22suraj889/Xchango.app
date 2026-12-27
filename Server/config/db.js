const mongoose = require("mongoose");
const { MONGODB_URI } = require("./env");
const User = require("../modules/auth/auth.model");

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(MONGODB_URI);
    await User.init();

    const phoneIndex = (await User.collection.indexes()).find(
      (index) =>
        index.unique &&
        index.key.phone === 1 &&
        Object.keys(index.key).length === 1
    );
    if (phoneIndex) {
      await User.collection.dropIndex(phoneIndex.name);
      console.log("Removed unique phone index.");
    }

    console.log(`MongoDB connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`MongoDB connection error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
