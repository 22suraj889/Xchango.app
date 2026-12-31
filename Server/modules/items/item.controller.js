const Item = require("./item.model");
const { createHash } = require("node:crypto");
const { operationId, saveOperation } = require("../../utils/operation");
const {
  geoWithinQuery,
  geoNearQuery,
  buildFullAddress,
  geocodeAddress,
} = require("../../utils/geo.util");

// ─── Get Items (paginated, with optional distance filter) ──

// Public responses opt in to fields. Owners edit from /items/mine.
function publicListing(item, lat, lng) {
  const { _id, name, description, worth, images, city, state, status, isForExchange,
    createdAt, updatedAt, owner } = item;
  const listing = { _id, name, description, worth, images, city, state, status,
    isForExchange, createdAt, updatedAt, address: [city, state].filter(Boolean).join(", "),
    owner: owner && { _id: owner._id, username: owner.username, profilePicture: owner.profilePicture } };
  const point = item.location?.coordinates;
  if (lat != null && lng != null && point?.length === 2) {
    const rad = Math.PI / 180;
    const a = Math.sin((point[1] - lat) * rad / 2) ** 2 +
      Math.cos(lat * rad) * Math.cos(point[1] * rad) * Math.sin((point[0] - lng) * rad / 2) ** 2;
    listing.distanceKm = Math.round(12742 * Math.asin(Math.min(1, Math.sqrt(a))));
  }
  return listing;
}

const getItems = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const { lat, lng, maxDistance, excludeOwner } = req.query;

    // Build query filter
    let filter = {
      status: { $in: ["AVAILABLE", "PENDING"] },
      isForExchange: { $ne: false },
    };

    // Exclude a specific owner's items (so users don't see their own)
    if (excludeOwner) {
      filter.owner = { $ne: excludeOwner };
    }

    let countFilter = filter;
    const hasLocationFilter =
      lat !== undefined || lng !== undefined || maxDistance !== undefined;
    if (hasLocationFilter) {
      const latitude = Number(lat);
      const longitude = Number(lng);
      const maxDistanceKm = Number(maxDistance);

      if (
        lat === undefined ||
        lng === undefined ||
        maxDistance === undefined ||
        !Number.isFinite(latitude) ||
        Math.abs(latitude) > 90 ||
        !Number.isFinite(longitude) ||
        Math.abs(longitude) > 180 ||
        !Number.isFinite(maxDistanceKm) ||
        maxDistanceKm < 0
      ) {
        return res.status(400).json({
          success: false,
          error: "A valid latitude, longitude, and distance are required.",
        });
      }

      countFilter = {
        ...filter,
        ...geoWithinQuery("location", longitude, latitude, maxDistanceKm),
      };
      filter = {
        ...filter,
        ...geoNearQuery("location", longitude, latitude, maxDistanceKm),
      };
    }

    const itemsQuery = Item.find(filter)
      .populate("owner", "username profilePicture")
      .skip(skip)
      .limit(limit)
      .lean();
    if (!hasLocationFilter) {
      itemsQuery.sort({ updatedAt: -1 });
    }

    const [items, total] = await Promise.all([
      itemsQuery,
      Item.countDocuments(countFilter),
    ]);

    res.json({
      success: true,
      items: items.map(item => publicListing(item, lat, lng)),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get My Items (current user's items) ───────────────────

const getMyItems = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 50));
    const skip = (page - 1) * limit;

    const filter = {
      owner: req.user.userId,
      status: { $ne: "EXCHANGED" },
    };

    const [items, total] = await Promise.all([
      Item.find(filter)
        .select("+operationId")
        .populate("owner", "username profilePicture")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      Item.countDocuments(filter),
    ]);

    res.json({
      success: true,
      items,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    });
  } catch (error) {
    next(error);
  }
};

// ─── Get Item by ID ────────────────────────────────────────

const getItemById = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id)
      .populate("owner", "username profilePicture")
      .lean();

    if (!item || item.isForExchange === false || item.status === "EXCHANGED") {
      return res.status(404).json({
        success: false,
        error: "Item not found.",
      });
    }

    res.json({
      success: true,
      item: publicListing(item),
    });
  } catch (error) {
    next(error);
  }
};

// ─── Create Item ───────────────────────────────────────────

const createItem = async (req, res, next) => {
  try {
    const id = operationId(req.body.operationId);
    const {
      name,
      description,
      worth,
      images,
      phone,
      houseNumber,
      building,
      landmark,
      city,
      state,
      pincode,
      isForExchange,
    } = req.body;

    // ── Validation ──────────────────────────────────────────
    const errors = [];

    if (!name || !name.trim()) {
      errors.push("Item name is required.");
    }
    if (!images || !Array.isArray(images) || images.length === 0) {
      errors.push("At least one image is required.");
    }
    if (!phone || !phone.trim()) {
      errors.push("Phone number is required.");
    }
    if (!city || !city.trim()) {
      errors.push("City is required.");
    }
    if (!state || !state.trim()) {
      errors.push("State is required.");
    }
    if (!pincode || !pincode.trim()) {
      errors.push("Pincode is required.");
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        error: errors.join(" "),
        errors,
      });
    }

    // ── Build address & geocode ─────────────────────────────
    const fullAddress = buildFullAddress({
      houseNumber: houseNumber || "",
      building: building || "",
      landmark: landmark || "",
      city,
      state,
      pincode,
      country: "India",
    });

    let locationData = { type: "Point", coordinates: [0, 0] };

    try {
      const geocoded = await geocodeAddress(fullAddress);
      if (
        geocoded &&
        geocoded.coordinates &&
        geocoded.coordinates[0] != null &&
        geocoded.coordinates[1] != null
      ) {
        locationData = { type: "Point", coordinates: geocoded.coordinates };
      }
    } catch (geoError) {
      console.warn("Geocoding failed, using default coordinates.");
    }

    // ── Create item ─────────────────────────────────────────
    const fields = {
      name: name.trim(),
      description: description || "",
      worth: worth || 0,
      images,
      phone: phone.trim(),
      houseNumber: houseNumber || "",
      building: building || "",
      landmark: landmark || "",
      city: city.trim(),
      state: state.trim(),
      pincode: pincode.trim(),
      isForExchange: isForExchange !== false,
    };
    // Compare the original submission even if the listing was subsequently
    // edited or geocoding returned a different location on the second request.
    const operationHash = id && createHash("sha256").update(JSON.stringify(fields)).digest("hex");
    const candidate = new Item({
      ...fields, address: fullAddress, location: locationData, owner: req.user.userId,
      operationId: id, operationHash,
    });
    const { saved: item } = await saveOperation(candidate, "owner",
      existing => existing.operationHash === operationHash);

    // Populate owner info before returning
    await item.populate("owner", "username profilePicture");
    // Replays explicitly selected the normally private fingerprint.
    const result = item.toObject();
    delete result.operationHash;
    delete result.operationId;

    res.status(201).json({
      success: true,
      message: "Item created successfully.",
      item: result,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Update Item ───────────────────────────────────────────

const updateItem = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        error: "Item not found.",
      });
    }

    // Only owner can update
    if (item.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        error: "You can only update your own items.",
      });
    }

    const allowedUpdates = [
      "name",
      "description",
      "worth",
      "images",
      "phone",
      "houseNumber",
      "building",
      "landmark",
      "city",
      "state",
      "pincode",
      "address",
      "location",
      "isForExchange",
    ];
    const updates = {};
    const addressFields = [
      "houseNumber",
      "building",
      "landmark",
      "city",
      "state",
      "pincode",
    ];
    const addressChanged = addressFields.some(
      (field) => req.body[field] !== undefined
    );

    for (const key of allowedUpdates) {
      if (req.body[key] !== undefined) {
        if (key === "location") {
          updates.location = {
            type: "Point",
            coordinates: req.body.location.coordinates,
          };
        } else {
          updates[key] = req.body[key];
        }
      }
    }

    if (addressChanged) {
      const address = buildFullAddress({
        houseNumber: req.body.houseNumber ?? item.houseNumber,
        building: req.body.building ?? item.building,
        landmark: req.body.landmark ?? item.landmark,
        city: req.body.city ?? item.city,
        state: req.body.state ?? item.state,
        pincode: req.body.pincode ?? item.pincode,
        country: "India",
      });
      const geocoded = await geocodeAddress(address);

      if (!geocoded) {
        return res.status(400).json({
          success: false,
          error: "Could not locate the updated address. Please check it and try again.",
        });
      }

      updates.address = address;
      updates.location = {
        type: "Point",
        coordinates: geocoded.coordinates,
      };
    }

    const updatedItem = await Item.findByIdAndUpdate(
      req.params.id,
      updates,
      { new: true, runValidators: true }
    ).populate("owner", "username profilePicture");

    res.json({
      success: true,
      message: "Item updated successfully.",
      item: updatedItem,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Delete Item ───────────────────────────────────────────

const deleteItem = async (req, res, next) => {
  try {
    const item = await Item.findById(req.params.id);

    if (!item) {
      return res.status(404).json({
        success: false,
        error: "Item not found.",
      });
    }

    // Only owner can delete
    if (item.owner.toString() !== req.user.userId) {
      return res.status(403).json({
        success: false,
        error: "You can only delete your own items.",
      });
    }

    await Item.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: "Item deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getItems,
  getMyItems,
  getItemById,
  createItem,
  updateItem,
  deleteItem,
};
