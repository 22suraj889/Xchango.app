const Item = require("./item.model");
const { nearSphereQuery } = require("../../utils/geo.util");

// ─── Get Items (paginated, with optional distance filter) ──

const getItems = async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 20));
    const skip = (page - 1) * limit;

    const { lat, lng, maxDistance } = req.query;

    // Build query filter
    let filter = { status: "AVAILABLE" };

    // Distance filter (if lat, lng, maxDistance are all provided)
    if (lat && lng && maxDistance) {
      const geoFilter = nearSphereQuery(
        "location",
        lng,
        lat,
        parseFloat(maxDistance)
      );
      filter = { ...filter, ...geoFilter };
    }

    const [items, total] = await Promise.all([
      Item.find(filter)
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
      .populate("owner", "username email profilePicture")
      .lean();

    if (!item) {
      return res.status(404).json({
        success: false,
        error: "Item not found.",
      });
    }

    res.json({
      success: true,
      item,
    });
  } catch (error) {
    next(error);
  }
};

// ─── Create Item ───────────────────────────────────────────

const createItem = async (req, res, next) => {
  try {
    const { name, description, worth, images, address, location } = req.body;

    if (!name || worth === undefined || !address || !location) {
      return res.status(400).json({
        success: false,
        error:
          "Required fields: name, worth, address, location (with coordinates).",
      });
    }

    const item = new Item({
      name,
      description,
      worth,
      images: images || [],
      address,
      location: {
        type: "Point",
        coordinates: location.coordinates, // [lng, lat]
      },
      owner: req.user.userId,
    });

    await item.save();

    // Populate owner info before returning
    await item.populate("owner", "username profilePicture");

    res.status(201).json({
      success: true,
      message: "Item created successfully.",
      item,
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
      "address",
      "location",
    ];
    const updates = {};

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
  getItemById,
  createItem,
  updateItem,
  deleteItem,
};
