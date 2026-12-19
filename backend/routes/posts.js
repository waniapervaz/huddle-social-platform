

const router = require("express").Router();

const mongoose = require("mongoose");
const Post = require("../models/Post");
const User = require("../models/User");
const Notification = require("../models/Notification");
const auth = require("../middleware/auth");


router.get("/", auth, async (req, res) => {
  try {
    const posts = await Post.find()
      .populate("author", "name email avatar")
      .populate("likes", "name avatar")
      .populate("comments.user", "name email avatar")
      .sort({ createdAt: -1 });

    res.json(posts);
  } catch (error) {
    console.error("GET POSTS ERROR:", error);
    res.status(500).json({ message: "Could not load posts." });
  }
});
router.post("/", auth, async (req, res) => {
  try {
    const text = (req.body.text || req.body.content || "").trim();
    const image = req.body.image || "";

    if (!text && !image) {
      return res.status(400).json({
        message: "Write something or add an image."
      });
    }
    const post = await Post.create({
      author: req.userId,
      text: text || " ",
      image
    });
    await post.populate("author", "name email avatar");

    res.status(201).json(post);
  } catch (error) {
    console.error("CREATE POST ERROR:", error);
    res.status(500).json({ message: "Could not create post." });
  }
});

router.delete("/:id", auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid post ID." });
    }

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found." });
    }
    if (String(post.author) !== String(req.userId)) {
      return res.status(403).json({
        message: "You can only delete your own posts."
      });
    }

    await Post.findByIdAndDelete(req.params.id);

    res.json({ message: "Post deleted successfully." });
  } catch (error) {
    console.error("DELETE POST ERROR:", error);
    res.status(500).json({ message: "Could not delete post." });
  }
});
router.put("/:id/like", auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid post ID." });
    }

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found." });
    }

    const alreadyLiked = post.likes.some(
      id => String(id) === String(req.userId)
    );

    if (alreadyLiked) {
      post.likes.pull(req.userId);
    } else {
      post.likes.addToSet(req.userId);

      if (String(post.author) !== String(req.userId)) {
        try {
          const sender = await User.findById(req.userId).select("name");

          await Notification.create({
            recipient: post.author,
            sender: req.userId,
            type: "like",
            post: post._id,
            message: `${sender?.name || "Someone"} liked your post`
          });
        } catch (notificationError) {
          console.error("LIKE NOTIFICATION ERROR:", notificationError);
        }
      }
    }

    await post.save();

    res.json({
      message: alreadyLiked ? "Post unliked." : "Post liked.",
      likes: post.likes.map(id => String(id)),
      liked: !alreadyLiked
    });
  } catch (error) {
    console.error("LIKE ERROR:", error);
    res.status(500).json({ message: "Could not update like." });
  }
});


router.post("/:id/comments", auth, async (req, res) => {
  try {
    const text = (req.body.text || req.body.content || "").trim();

    if (!text) {
      return res.status(400).json({
        message: "Comment cannot be empty."
      });
    }

    const post = await Post.findById(req.params.id);

    if (!post) {
      return res.status(404).json({ message: "Post not found." });
    }

    post.comments.push({
      user: req.userId,
      text
    });

    await post.save();

    try {
      if (String(post.author) !== String(req.userId)) {
        const sender = await User.findById(req.userId).select("name");

        await Notification.create({
          recipient: post.author,
          sender: req.userId,
          type: "comment",
          post: post._id,
          message: `${sender?.name || "Someone"} commented on your post`
        });
      }
    } catch (notificationError) {
      console.error("COMMENT NOTIFICATION ERROR:", notificationError);
    }

    await post.populate("comments.user", "name email avatar");

    res.status(201).json(post.comments);
  } catch (error) {
    console.error("ADD COMMENT ERROR:", error);
    res.status(500).json({ message: "Could not add comment." });
  }
});


router.delete("/:postId/comments/:commentId", auth, async (req, res) => {
  try {
    const { postId, commentId } = req.params;

    const post = await Post.findById(postId);

    if (!post) {
      return res.status(404).json({ message: "Post not found." });
    }

    const comment = post.comments.id(commentId);

    if (!comment) {
      return res.status(404).json({ message: "Comment not found." });
    }

    if (String(comment.user) !== String(req.userId)) {
      return res.status(403).json({
        message: "You can only delete your own comments."
      });
    }

    comment.deleteOne();
    await post.save();

    res.json({
      message: "Comment deleted successfully.",
      comments: post.comments
    });
  } catch (error) {
    console.error("DELETE COMMENT ERROR:", error);
    res.status(500).json({
      message: "Could not delete comment."
    });
  }
});

module.exports = router;
