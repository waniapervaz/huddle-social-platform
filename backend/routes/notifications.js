
const router = require("express").Router();
const Notification = require("../models/Notification");
const auth = require("../middleware/auth");

// GET NOTIFICATIONS
router.get("/", auth, async (req, res) => {
  const notifications = await Notification.find({
    recipient: req.userId
  })
    .populate("sender", "name avatar")
    .populate("post", "text")
    .sort({ createdAt: -1 });

  res.json(notifications);
});

// MARK ALL AS READ
router.put("/read", auth, async (req, res) => {
  await Notification.updateMany(
    { recipient: req.userId },
    { read: true }
  );

  res.json({
    message: "Notifications marked as read."
  });
});

// MARK SINGLE NOTIFICATION AS READ
router.put("/:id/read", auth, async (req, res) => {
  const notification = await Notification.findOneAndUpdate(
    {
      _id: req.params.id,
      recipient: req.userId
    },
    { read: true },
    { new: true }
  );

  if (!notification) {
    return res.status(404).json({
      message: "Notification not found."
    });
  }

  res.json(notification);
});

// DELETE NOTIFICATION
router.delete("/:id", auth, async (req, res) => {
  const notification = await Notification.findOneAndDelete({
    _id: req.params.id,
    recipient: req.userId
  });

  if (!notification) {
    return res.status(404).json({
      message: "Notification not found."
    });
  }

  res.json({
    message: "Notification deleted."
  });
});

module.exports = router;
