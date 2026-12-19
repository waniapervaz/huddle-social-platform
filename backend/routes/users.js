
const router = require("express").Router();
const User = require("../models/User");
const Notification = require("../models/Notification");
const auth = require("../middleware/auth");

const safeUser = (user) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  bio: user.bio,
  avatar: user.avatar,
  followers: user.followers,
  following: user.following
});

// GET MY PROFILE
router.get("/me", auth, async (req, res) => {
  const user = await User.findById(req.userId);

  if (!user) {
    return res.status(404).json({
      message: "User not found."
    });
  }

  res.json(safeUser(user));
});

router.put("/me", auth, async (req, res) => {
  const { name, bio, avatar } = req.body;

  if (!name?.trim()) {
    return res.status(400).json({
      message: "Name cannot be empty."
    });
  }

  const user = await User.findByIdAndUpdate(
    req.userId,
    {
      name: name.trim(),
      bio: (bio || "").slice(0, 240),
      avatar: avatar || ""
    },
    { new: true, runValidators: true }
  );

  if (!user) {
    return res.status(404).json({
      message: "User not found."
    });
  }

  res.json(safeUser(user));
});

// GET ALL USERS
router.get("/", auth, async (req, res) => {
  const users = await User.find({
    _id: { $ne: req.userId }
  })
    .select("-password")
    .sort({ createdAt: -1 });

  res.json(users.map(safeUser));
});

// FOLLOW / UNFOLLOW
router.put("/:id/follow", auth, async (req, res) => {
  try {
    if (req.params.id === req.userId) {
      return res.status(400).json({
        message: "You cannot follow yourself."
      });
    }

    const [me, target] = await Promise.all([
      User.findById(req.userId),
      User.findById(req.params.id)
    ]);

    if (!me || !target) {
      return res.status(404).json({
        message: "User not found."
      });
    }

    const alreadyFollowing = me.following.some(
      id => id.toString() === target._id.toString()
    );

    if (alreadyFollowing) {
      me.following.pull(target._id);
      target.followers.pull(me._id);
    } else {
      me.following.addToSet(target._id);
      target.followers.addToSet(me._id);

      await Notification.create({
        recipient: target._id,
        sender: me._id,
        type: "follow",
        message: `${me.name} started following you`
      });
    }

    await Promise.all([me.save(), target.save()]);

    res.json({
      following: !alreadyFollowing,
      user: safeUser(target)
    });

  } catch (error) {
    res.status(500).json({
      message: "Could not update follow status."
    });
  }
});

module.exports = router;
