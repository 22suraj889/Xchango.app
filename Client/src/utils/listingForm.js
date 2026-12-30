// Both screens submit only editable fields, even when editing a full server record.
function prepareListing({
  name, description, worth, images, phone, houseNumber, building, landmark,
  city, state, pincode, isForExchange,
}) {
  const errors = {};
  const amount = Number(worth);
  if (!name.trim()) errors.name = "Item name is required";
  // Blank text also converts to zero, but only an explicit zero is valid.
  if (!worth.trim() || !Number.isFinite(amount) || amount < 0) {
    errors.worth = "Enter a valid item worth in rupees";
  }
  if (images.length === 0) errors.images = "At least one photo is required";
  if (!city.trim()) errors.city = "City is required";
  if (!state.trim()) errors.state = "State is required";
  if (!pincode.trim()) errors.pincode = "Pincode is required";
  if (!phone.trim()) errors.phone = "Phone number is required";
  if (Object.keys(errors).length) return { errors };

  return {
    errors,
    payload: {
      name: name.trim(),
      description: description.trim(),
      worth: amount,
      images,
      phone: phone.trim(),
      houseNumber: houseNumber.trim(),
      building: building.trim(),
      landmark: landmark.trim(),
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      isForExchange,
    },
  };
}

module.exports = { prepareListing };
