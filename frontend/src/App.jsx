
import { useEffect, useMemo, useState } from "react";
import {
  Home, Users, Bell, UserRound, LogOut, Heart,
  MessageCircle, Plus, Search, Trash2, Menu, Send,
  Check, X, Camera, Image as ImageIcon, Settings, Leaf
} from "lucide-react";

import api from "./api";
import "./App.css";

const getId = (item) => {
  if (!item) return "";
  if (typeof item === "object") {
    return item._id || item.id || "";
  }
  return item;
};

const getList = (data, key) => {
  if (Array.isArray(data)) return data;
  if (Array.isArray(data?.[key])) return data[key];
  if (Array.isArray(data?.data)) return data.data;
  if (Array.isArray(data?.data?.[key])) return data.data[key];
  return [];
};

const getPersonId = (item) => {
  if (!item) return "";
  if (typeof item === "object") {
    return getId(item.user || item.author || item);
  }
  return item;
};


function Avatar({ user, size = "" }) {
  const name = user?.name || user?.username || "User";
  const image = user?.avatar || user?.avatarUrl || "";

  return (
    <div className={`avatar ${size}`}>
      {image ? (
        <img
          src={image}
          alt={name}
          onError={(e) => {
            e.currentTarget.style.display = "none";
          }}
        />
      ) : (
        <span>{name.charAt(0).toUpperCase()}</span>
      )}
    </div>
  );
}


function App() {
  const [token, setToken] = useState(
    localStorage.getItem("socialconnect-token")
  );

  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(
        localStorage.getItem("socialconnect-user")
      ) || null;
    } catch {
      return null;
    }
  });

  const [page, setPage] = useState("home");
  const [authMode, setAuthMode] = useState("login");

  const [authForm, setAuthForm] = useState({
    name: "",
    email: "",
    password: ""
  });

  const [profileForm, setProfileForm] = useState({
    name: "",
    bio: "",
    avatar: ""
  });

  const [posts, setPosts] = useState([]);
  const [people, setPeople] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [postText, setPostText] = useState("");
  const [postImage, setPostImage] = useState("");
  const [commentText, setCommentText] = useState({});
  const [searchText, setSearchText] = useState("");

  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const currentUserId = getId(user);


  const showMessage = (text, isError = false) => {
    setMessage(isError ? "" : text);
    setError(isError ? text : "");

    window.setTimeout(() => {
      setMessage("");
      setError("");
    }, 3500);
  };


  const saveUser = (newUser, newToken = null) => {
    if (newToken) {
      localStorage.setItem("socialconnect-token", newToken);
      setToken(newToken);
    }

    if (newUser && typeof newUser === "object") {
      localStorage.setItem(
        "socialconnect-user",
        JSON.stringify(newUser)
      );

      setUser(newUser);

      setProfileForm({
        name: newUser.name || "",
        bio: newUser.bio || "",
        avatar: newUser.avatar || newUser.avatarUrl || ""
      });
    }
  };

  const loadData = async () => {
    const results = await Promise.allSettled([
      api.get("/posts"),
      api.get("/users"),
      api.get("/notifications"),
      api.get("/users/me")
    ]);

    if (results[0].status === "fulfilled") {
      const data = results[0].value.data;
      setPosts(getList(data, "posts").filter(Boolean));
    }

    if (results[1].status === "fulfilled") {
      const data = results[1].value.data;
      setPeople(getList(data, "users").filter(Boolean));
    }

    if (results[2].status === "fulfilled") {
      const data = results[2].value.data;
      setNotifications(
        getList(data, "notifications").filter(Boolean)
      );
    }

    if (results[3].status === "fulfilled") {
      const data = results[3].value.data;
      const me = data?.user || data;

      if (me && getId(me)) {
        saveUser(me);
      }
    }
  };

  useEffect(() => {
    if (!token) return;

    let active = true;

    const start = async () => {
      setLoading(true);

      try {
        await loadData();
      } catch (err) {
        if (active) {
          showMessage("Unable to load your account.", true);
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    start();

    return () => {
      active = false;
    };
  }, [token]);



  const filteredPeople = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    return people.filter((person) => {
      if (!person) return false;

      if (
        currentUserId &&
        String(getId(person)) === String(currentUserId)
      ) {
        return false;
      }

      const text = [
        person.name,
        person.email,
        person.bio
      ].join(" ").toLowerCase();

      return !query || text.includes(query);
    });
  }, [people, searchText, currentUserId]);

  const unreadCount = notifications.filter(
    (item) => !item.isRead && !item.read
  ).length;


  const handleAuth = async (e) => {
    e.preventDefault();
    setBusy(true);

    try {
      const endpoint =
        authMode === "login"
          ? "/auth/login"
          : "/auth/register";

      const payload =
        authMode === "login"
          ? {
              email: authForm.email,
              password: authForm.password
            }
          : authForm;

      const response = await api.post(endpoint, payload);
      const data = response.data;

      const newToken = data.token || data.accessToken;
      const newUser = data.user || data;

      if (!newToken) {
        throw new Error("Token was not received from server.");
      }

      saveUser(newUser, newToken);
      setPage("home");

      showMessage("Welcome to Huddle!");
    } catch (err) {
      showMessage(
        err.response?.data?.message || err.message || "Authentication failed.",
        true
      );
    } finally {
      setBusy(false);
    }
  };


  const logout = () => {
    localStorage.removeItem("socialconnect-token");
    localStorage.removeItem("socialconnect-user");

    setToken(null);
    setUser(null);
    setPosts([]);
    setPeople([]);
    setNotifications([]);
    setPage("home");
    setMobileOpen(false);
  };


  const createPost = async (e) => {
    e.preventDefault();

    if (!postText.trim()) {
      showMessage("Please write something before posting.", true);
      return;
    }

    setBusy(true);

    try {
      await api.post("/posts", {
        text: postText.trim(),
        image: postImage.trim()
      });

      setPostText("");
      setPostImage("");

      await loadData();

      showMessage("Post shared successfully!");
    } catch (err) {
      showMessage(
        err.response?.data?.message || "Could not create post.",
        true
      );
    } finally {
      setBusy(false);
    }
  };
  const deletePost = async (postId) => {
    if (!postId) return;

    if (!window.confirm("Are you sure you want to delete this post?")) {
      return;
    }

    try {
      await api.delete(`/posts/${postId}`);

      setPosts((oldPosts) =>
        oldPosts.filter(
          (post) => String(getId(post)) !== String(postId)
        )
      );

      showMessage("Post deleted successfully!");
    } catch (err) {
      showMessage(
        err.response?.data?.message || "Could not delete post.",
        true
      );
    }
  };


  const getAuthor = (post) =>
    post?.author || post?.user || post?.createdBy || {};

  const getPostText = (post) =>
    post?.text || post?.content || "";

  const getPostImage = (post) =>
    post?.image || post?.imageUrl || "";

  const getLikes = (post) =>
    Array.isArray(post?.likes) ? post.likes : [];

  const getComments = (post) =>
    Array.isArray(post?.comments) ? post.comments : [];

  const hasLiked = (post) => {
    return getLikes(post).some((entry) => {
      const likedUserId = getPersonId(entry);

      return (
        likedUserId &&
        String(likedUserId) === String(currentUserId)
      );
    });
  };


  const toggleLike = async (postId) => {
    if (!postId) return;

    try {
      const response = await api.put(
        `/posts/${postId}/like`
      );

      const data = response.data;

      // Different backend response formats handle karo
      const updatedLikes =
        Array.isArray(data)
          ? data
          : Array.isArray(data?.likes)
          ? data.likes
          : Array.isArray(data?.post?.likes)
          ? data.post.likes
          : null;

      if (updatedLikes) {
        setPosts((oldPosts) =>
          oldPosts.map((post) =>
            String(getId(post)) === String(postId)
              ? { ...post, likes: updatedLikes }
              : post
          )
        );
      } else {
    
        await loadData();
      }
    } catch (err) {
      showMessage(
        err.response?.data?.message || "Like failed.",
        true
      );
    }
  };

  const addComment = async (e, postId) => {
    e.preventDefault();

    const text = (commentText[postId] || "").trim();

    if (!text) {
      showMessage("Please write a comment.", true);
      return;
    }

    try {
      await api.post(
        `/posts/${postId}/comments`,
        { text }
      );

      setCommentText((old) => ({
        ...old,
        [postId]: ""
      }));


      await loadData();

      showMessage("Comment sent successfully!");
    } catch (err) {
      showMessage(
        err.response?.data?.message || "Could not send comment.",
        true
      );
    }
  };



  const deleteComment = async (postId, commentId) => {
    if (!postId || !commentId) return;

    if (!window.confirm("Are you sure you want to delete this comment?")) {
      return;
    }

    try {
      await api.delete(
        `/posts/${postId}/comments/${commentId}`
      );

      setPosts((oldPosts) =>
        oldPosts.map((post) => {
          if (String(getId(post)) !== String(postId)) {
            return post;
          }

          return {
            ...post,
            comments: getComments(post).filter(
              (comment) =>
                String(getId(comment)) !== String(commentId)
            )
          };
        })
      );

      showMessage("Comment deleted successfully!");
    } catch (err) {
      showMessage(
        err.response?.data?.message ||
          "Could not delete comment. Check the backend route.",
        true
      );
    }
  };


  const isFollowing = (person) => {
    const followers = Array.isArray(person?.followers)
      ? person.followers
      : [];

    return followers.some(
      (entry) =>
        String(getPersonId(entry)) === String(currentUserId)
    );
  };

  const toggleFollow = async (personId) => {
    if (!personId) return;

    try {
      await api.put(`/users/${personId}/follow`);
      await loadData();

      showMessage("Follow status updated!");
    } catch (err) {
      showMessage(
        err.response?.data?.message || "Follow failed.",
        true
      );
    }
  };

  // ================= UPDATE PROFILE =================

  const updateProfile = async (e) => {
    e.preventDefault();
    setBusy(true);

    try {
      const response = await api.put(
        "/users/me",
        profileForm
      );

      const updated = response.data.user || response.data;

      saveUser(updated);
      await loadData();

      showMessage("Profile updated successfully!");
    } catch (err) {
      showMessage(
        err.response?.data?.message || "Profile update failed.",
        true
      );
    } finally {
      setBusy(false);
    }
  };

  // ================= NOTIFICATIONS =================

  const markRead = async (id) => {
    if (!id) return;

    try {
      await api.put(`/notifications/${id}/read`);

      setNotifications((old) =>
        old.map((item) =>
          String(getId(item)) === String(id)
            ? { ...item, isRead: true, read: true }
            : item
        )
      );
    } catch {
      showMessage("Could not update notification.", true);
    }
  };

  const markAllRead = async () => {
    try {
      const unread = notifications.filter(
        (item) => !item.isRead && !item.read
      );

      await Promise.all(
        unread.map((item) =>
          api.put(`/notifications/${getId(item)}/read`)
        )
      );

      setNotifications((old) =>
        old.map((item) => ({
          ...item,
          isRead: true,
          read: true
        }))
      );

      showMessage("All notifications marked as read!");
    } catch {
      showMessage("Could not update notifications.", true);
    }
  };

  // ================= NAVIGATION =================

  const goTo = (nextPage) => {
    setPage(nextPage);
    setMobileOpen(false);
    setSearchText("");
  };

  const navItems = [
    { id: "home", label: "Home Feed", icon: Home },
    { id: "discover", label: "Find People", icon: Users },
    { id: "profile", label: "My Profile", icon: UserRound },
    { id: "notifications", label: "Notifications", icon: Bell }
  ];

  // ================= LOGIN / REGISTER PAGE =================

  if (!token) {
    return (
      <div className="auth-page">
        <div className="auth-decoration">
          <div className="auth-decoration-circle circle-one" />
          <div className="auth-decoration-circle circle-two" />
        </div>

        <div className="auth-card">
          <div className="auth-logo">
            <Leaf size={24} /> huddle
          </div>

          <p className="auth-eyebrow">
            A little space to connect
          </p>

          <h1>
            {authMode === "login"
              ? "Welcome back."
              : "Join the community."}
          </h1>

          <p className="auth-description">
            {authMode === "login"
              ? "Sign in to catch up with your people."
              : "Create an account and start sharing your moments."}
          </p>

          {error && (
            <div className="alert alert-error">{error}</div>
          )}

          <form onSubmit={handleAuth}>
            {authMode === "register" && (
              <label className="form-field">
                Your name
                <input
                  required
                  value={authForm.name}
                  onChange={(e) =>
                    setAuthForm({
                      ...authForm,
                      name: e.target.value
                    })
                  }
                  placeholder="Enter your name"
                />
              </label>
            )}

            <label className="form-field">
              Email address
              <input
                type="email"
                required
                value={authForm.email}
                onChange={(e) =>
                  setAuthForm({
                    ...authForm,
                    email: e.target.value
                  })
                }
                placeholder="you@example.com"
              />
            </label>

            <label className="form-field">
              Password
              <input
                type="password"
                required
                value={authForm.password}
                onChange={(e) =>
                  setAuthForm({
                    ...authForm,
                    password: e.target.value
                  })
                }
                placeholder="Enter your password"
                minLength={6}
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary auth-submit"
              disabled={busy}
            >
              {busy
                ? "Please wait..."
                : authMode === "login"
                ? "Sign in"
                : "Create account"}
            </button>
          </form>

          <div className="auth-switch">
            {authMode === "login"
              ? "New to Huddle?"
              : "Already have an account?"}

            <button
              type="button"
              onClick={() => {
                setAuthMode(
                  authMode === "login" ? "register" : "login"
                );
                setError("");
              }}
            >
              {authMode === "login"
                ? "Create account"
                : "Sign in"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ================= MAIN APPLICATION =================

  return (
    <div className="app-shell">
      {mobileOpen && (
        <button
          type="button"
          className="mobile-overlay"
          onClick={() => setMobileOpen(false)}
          aria-label="Close menu"
        />
      )}

      <div className="app-layout">

        {/* LEFT SIDEBAR */}

        <aside className={`sidebar ${mobileOpen ? "sidebar-open" : ""}`}>
          <div className="sidebar-brand">
            <div className="brand-icon">
              <Leaf size={23} />
            </div>
            <span className="brand-name">
              huddle<span>.</span>
            </span>
          </div>

          <div className="sidebar-user">
            <Avatar user={user} size="avatar-large" />
            <div className="sidebar-user-details">
              <strong>{user?.name || "Member"}</strong>
              <span>{user?.email}</span>
            </div>
          </div>

          <p className="sidebar-label">MENU</p>

          <nav className="sidebar-nav">
            {navItems.map(({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                className={`nav-link ${page === id ? "active" : ""}`}
                onClick={() => goTo(id)}
              >
                <Icon size={19} />
                <span>{label}</span>

                {id === "notifications" && unreadCount > 0 && (
                  <span className="nav-count">{unreadCount}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="sidebar-bottom">
            <div className="sidebar-note">
              <span className="note-mark">✳</span>
              <p>Good things happen when we connect.</p>
            </div>

            <button
              type="button"
              className="nav-link logout-link"
              onClick={logout}
            >
              <LogOut size={19} />
              <span>Log out</span>
            </button>

            <span className="sidebar-copyright">
              © 2026 huddle
            </span>
          </div>
        </aside>

        {/* CENTER CONTENT */}

        <main className="main-content">

          {/* TOPBAR */}

          <header className="topbar">
            <button
              type="button"
              className="mobile-menu-button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open menu"
            >
              <Menu size={22} />
            </button>

            <div className="topbar-search">
              <Search size={18} />
              <input
                value={searchText}
                placeholder="Search people..."
                onFocus={() => setPage("discover")}
                onChange={(e) => {
                  setSearchText(e.target.value);
                  setPage("discover");
                }}
              />

              {searchText && (
                <button
                  type="button"
                  className="clear-search"
                  onClick={() => setSearchText("")}
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <button
              type="button"
              className="topbar-avatar"
              onClick={() => goTo("profile")}
            >
              <Avatar user={user} />
            </button>
          </header>

          {/* ALERT */}

          {(message || error) && (
            <div className={`alert ${error ? "alert-error" : "alert-success"}`}>
              {error || message}
              <button
                type="button"
                onClick={() => {
                  setMessage("");
                  setError("");
                }}
              >
                <X size={15} />
              </button>
            </div>
          )}

          {loading ? (
            <div className="loading-state">
              Loading your Huddle...
            </div>
          ) : (
            <div className="content-area">

              {/* ================= HOME FEED ================= */}

              {page === "home" && (
                <>
                  <div className="page-heading">
                    <div>
                      <p className="eyebrow">YOUR COMMUNITY</p>
                      <h1>Home Feed</h1>
                      <p className="page-subtitle">
                        See what your people are up to today.
                      </p>
                    </div>
                  </div>

                  {/* CREATE POST */}

                  <section className="create-post-card">
                    <div className="create-post-top">
                      <Avatar user={user} />
                      <div>
                        <strong>
                          Share something, {user?.name?.split(" ")[0] || "there"}.
                        </strong>
                        <span>Your people would love to hear it.</span>
                      </div>
                    </div>

                    <form onSubmit={createPost}>
                      <textarea
                        value={postText}
                        onChange={(e) => setPostText(e.target.value)}
                        placeholder="What's happening in your world?"
                      />

                      <div className="image-url-field">
                        <ImageIcon size={17} />
                        <input
                          value={postImage}
                          onChange={(e) => setPostImage(e.target.value)}
                          placeholder="Add an image URL (optional)"
                        />
                      </div>

                      <div className="create-post-footer">
                        <span>
                          <Camera size={16} />
                          A moment worth sharing
                        </span>

                        <button
                          type="submit"
                          className="btn btn-primary"
                          disabled={busy || !postText.trim()}
                        >
                          <Send size={17} />
                          {busy ? "Sharing..." : "Share Post"}
                        </button>
                      </div>
                    </form>
                  </section>

                  <div className="feed-heading">
                    <h2>Latest updates</h2>
                    <span>{posts.length} posts</span>
                  </div>

                  {posts.length === 0 ? (
                    <div className="empty-state">
                      <div className="empty-icon">
                        <MessageCircle size={24} />
                      </div>
                      <h3>Your feed is quiet</h3>
                      <p>
                        Be the first to share something with your community.
                      </p>
                    </div>
                  ) : (
                    posts.map((post) => {
                      if (!post) return null;

                      const author = getAuthor(post);
                      const postId = getId(post);
                      const comments = getComments(post);

                      const ownPost =
                        getId(author) &&
                        String(getId(author)) === String(currentUserId);

                      return (
                        <article className="post-card" key={postId}>

                          {/* POST HEADER */}

                          <div className="post-header">
                            <Avatar user={author} />

                            <div className="post-author">
                              <strong>
                                {author?.name || author?.username || "Huddle member"}
                              </strong>
                              <span>
                                {post.createdAt
                                  ? new Date(post.createdAt).toLocaleString()
                                  : "Recently"}
                              </span>
                            </div>

                            {ownPost && (
                              <button
                                type="button"
                                className="icon-button delete-post"
                                title="Delete post"
                                aria-label="Delete post"
                                onClick={() => deletePost(postId)}
                              >
                                <Trash2 size={17} />
                              </button>
                            )}
                          </div>

                          {/* POST TEXT */}

                          {getPostText(post) && (
                            <p className="post-text">
                              {getPostText(post)}
                            </p>
                          )}

                          {/* POST IMAGE */}

                          {getPostImage(post) && (
                            <img
                              className="post-image"
                              src={getPostImage(post)}
                              alt="Post"
                              onError={(e) => {
                                e.currentTarget.style.display = "none";
                              }}
                            />
                          )}

                          {/* POST STATS */}

                          <div className="post-stats">
                            <span>{getLikes(post).length} likes</span>
                            <span>{comments.length} comments</span>
                          </div>

                          {/* LIKE AND COMMENT BUTTONS */}

                          <div className="post-actions">
                            <button
                              type="button"
                              className={`post-action ${hasLiked(post) ? "is-liked" : ""}`}
                              onClick={() => toggleLike(postId)}
                            >
                              <Heart
                                size={19}
                                fill={hasLiked(post) ? "currentColor" : "none"}
                              />
                              {hasLiked(post) ? "Liked" : "Like"}
                            </button>

                            <button
                              type="button"
                              className="post-action"
                              onClick={() =>
                                document
                                  .getElementById(`comment-${postId}`)
                                  ?.focus()
                              }
                            >
                              <MessageCircle size={19} />
                              Comment
                            </button>
                          </div>

                          {/* COMMENTS LIST */}

                          {comments.length > 0 && (
                            <div className="comments-list">
                              {comments.map((comment, index) => {
                                if (!comment) return null;

                                const commenter =
                                  comment.user && typeof comment.user === "object"
                                    ? comment.user
                                    : comment.author && typeof comment.author === "object"
                                    ? comment.author
                                    : {};

                                const commentId = getId(comment);

                                const commenterId = getPersonId(
                                  comment.user || comment.author
                                );

                                const ownComment =
                                  commenterId &&
                                  String(commenterId) === String(currentUserId);

                                return (
                                  <div
                                    className="comment-item"
                                    key={commentId || index}
                                  >
                                    <Avatar
                                      user={commenter}
                                      size="avatar-small"
                                    />

                                    <div className="comment-bubble">
                                      <strong>
                                        {commenter?.name ||
                                          commenter?.username ||
                                          "Member"}
                                      </strong>
                                      <p>
                                        {comment.text || comment.content || ""}
                                      </p>
                                    </div>

                                    {ownComment && commentId && (
                                      <button
                                        type="button"
                                        className="icon-button delete-comment"
                                        title="Delete comment"
                                        aria-label="Delete comment"
                                        onClick={() =>
                                          deleteComment(postId, commentId)
                                        }
                                      >
                                        <Trash2 size={16} />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* COMMENT INPUT AND SEND BUTTON */}

                          <form
                            className="comment-form"
                            onSubmit={(e) => addComment(e, postId)}
                          >
                            <Avatar user={user} size="avatar-small" />

                            <input
                              id={`comment-${postId}`}
                              value={commentText[postId] || ""}
                              onChange={(e) =>
                                setCommentText((old) => ({
                                  ...old,
                                  [postId]: e.target.value
                                }))
                              }
                              placeholder="Write a comment..."
                            />

                            <button
                              type="submit"
                              disabled={!commentText[postId]?.trim()}
                              aria-label="Send comment"
                              title="Send comment"
                            >
                              <Send size={17} />
                            </button>
                          </form>
                        </article>
                      );
                    })
                  )}
                </>
              )}

              {/* ================= FIND PEOPLE ================= */}

              {page === "discover" && (
                <>
                  <div className="page-heading">
                    <div>
                      <p className="eyebrow">MEET YOUR COMMUNITY</p>
                      <h1>Find People</h1>
                      <p className="page-subtitle">
                        Discover people and grow your community.
                      </p>
                    </div>
                  </div>

                  <div className="discover-search">
                    <Search size={19} />
                    <input
                      value={searchText}
                      onChange={(e) => setSearchText(e.target.value)}
                      placeholder="Search people by name..."
                    />
                    {searchText && (
                      <button
                        type="button"
                        onClick={() => setSearchText("")}
                      >
                        <X size={16} />
                      </button>
                    )}
                  </div>

                  <div className="section-row">
                    <h2>People you may know</h2>
                    <span>{filteredPeople.length} members</span>
                  </div>

                  {filteredPeople.length === 0 ? (
                    <div className="empty-state">
                      <Users size={24} />
                      <h3>No people found</h3>
                      <p>Try another search.</p>
                    </div>
                  ) : (
                    <div className="people-grid">
                      {filteredPeople.map((person) => {
                        const personId = getId(person);
                        const following = isFollowing(person);

                        return (
                          <article className="person-card" key={personId}>
                            <div className="person-card-cover" />
                            <Avatar user={person} size="avatar-person" />

                            <h3>{person.name || "Huddle member"}</h3>
                            <p className="person-bio">
                              {person.bio || "Huddle member"}
                            </p>

                            <div className="person-stats">
                              <span>
                                <strong>{person.followers?.length || 0}</strong>
                                Followers
                              </span>
                              <span>
                                <strong>{person.following?.length || 0}</strong>
                                Following
                              </span>
                            </div>

                            <button
                              type="button"
                              className={`btn ${following ? "btn-following" : "btn-primary"} follow-button`}
                              onClick={() => toggleFollow(personId)}
                            >
                              {following ? <Check size={16} /> : <Plus size={16} />}
                              {following ? "Following" : "Follow"}
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}

              {/* ================= MY PROFILE ================= */}

              {page === "profile" && (
                <>
                  <div className="page-heading">
                    <div>
                      <p className="eyebrow">YOUR SPACE</p>
                      <h1>My Profile</h1>
                      <p className="page-subtitle">
                        Make your profile feel like you.
                      </p>
                    </div>
                  </div>

                  <section className="profile-card">
                    <div className="profile-cover" />

                    <div className="profile-main">
                      <Avatar user={user} size="avatar-profile" />

                      <div className="profile-identity">
                        <h2>{user?.name}</h2>
                        <p>{user?.email}</p>
                        <span>{user?.bio || "Welcome to Huddle."}</span>
                      </div>
                    </div>

                    <div className="profile-stats">
                      <div>
                        <strong>{user?.followers?.length || 0}</strong>
                        <span>Followers</span>
                      </div>
                      <div>
                        <strong>{user?.following?.length || 0}</strong>
                        <span>Following</span>
                      </div>
                      <div>
                        <strong>
                          {posts.filter(
                            (post) =>
                              String(getId(getAuthor(post))) ===
                              String(currentUserId)
                          ).length}
                        </strong>
                        <span>Posts</span>
                      </div>
                    </div>
                  </section>

                  <section className="edit-profile-card">
                    <div className="section-row">
                      <div>
                        <h2>Edit profile</h2>
                        <p>Update your account information.</p>
                      </div>
                      <Settings size={19} />
                    </div>

                    <form
                      className="profile-form"
                      onSubmit={updateProfile}
                    >
                      <label className="form-field">
                        Full name
                        <input
                          required
                          value={profileForm.name}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              name: e.target.value
                            })
                          }
                        />
                      </label>

                      <label className="form-field">
                        Bio
                        <textarea
                          value={profileForm.bio}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              bio: e.target.value
                            })
                          }
                          placeholder="Tell people about yourself..."
                        />
                      </label>

                      <label className="form-field">
                        Profile photo URL
                        <input
                          value={profileForm.avatar}
                          onChange={(e) =>
                            setProfileForm({
                              ...profileForm,
                              avatar: e.target.value
                            })
                          }
                          placeholder="Paste image URL"
                        />
                      </label>

                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={busy}
                      >
                        {busy ? "Saving..." : "Save changes"}
                      </button>
                    </form>
                  </section>
                </>
              )}

              {/* ================= NOTIFICATIONS ================= */}

              {page === "notifications" && (
                <>
                  <div className="page-heading notification-heading">
                    <div>
                      <p className="eyebrow">STAY IN THE LOOP</p>
                      <h1>Notifications</h1>
                      <p className="page-subtitle">
                        The latest things happening around you.
                      </p>
                    </div>

                    {unreadCount > 0 && (
                      <button
                        type="button"
                        className="btn btn-light"
                        onClick={markAllRead}
                      >
                        <Check size={16} />
                        Mark all read
                      </button>
                    )}
                  </div>

                  {notifications.length === 0 ? (
                    <div className="empty-state">
                      <Bell size={24} />
                      <h3>All quiet for now</h3>
                      <p>
                        When someone interacts with you, you will see it here.
                      </p>
                    </div>
                  ) : (
                    <div className="notifications-list">
                      {notifications.map((item) => {
                        if (!item) return null;

                        const actor =
                          item.sender && typeof item.sender === "object"
                            ? item.sender
                            : item.from && typeof item.from === "object"
                            ? item.from
                            : item.user && typeof item.user === "object"
                            ? item.user
                            : {};

                        const read = item.isRead || item.read;

                        return (
                          <article
                            className={`notification-card ${read ? "" : "notification-unread"}`}
                            key={getId(item)}
                          >
                            <Avatar user={actor} />

                            <div className="notification-copy">
                              <p>
                                {item.message ||
                                  item.text ||
                                  `${actor?.name || "Someone"} interacted with you`}
                              </p>
                              <span>
                                {item.createdAt
                                  ? new Date(item.createdAt).toLocaleString()
                                  : "Recently"}
                              </span>
                            </div>

                            {!read && (
                              <button
                                type="button"
                                className="read-button"
                                onClick={() => markRead(getId(item))}
                              >
                                <Check size={15} />
                                Read
                              </button>
                            )}

                            {!read && <span className="unread-dot" />}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </main>

        {/* ================= RIGHT SIDEBAR ================= */}

        <aside className="right-sidebar">
          <section className="side-panel account-panel">
            <p className="side-panel-title">Your Account</p>

            <div className="account-user">
              <Avatar user={user} size="avatar-account" />
              <div>
                <strong>{user?.name}</strong>
                <span>{user?.email}</span>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-outline side-profile-button"
              onClick={() => goTo("profile")}
            >
              View profile
            </button>
          </section>

          <section className="side-panel">
            <div className="side-panel-heading">
              <p className="side-panel-title">People to Follow</p>
              <button
                type="button"
                onClick={() => goTo("discover")}
              >
                See all
              </button>
            </div>

            {people.filter(Boolean).filter(
              (person) =>
                String(getId(person)) !== String(currentUserId)
            ).slice(0, 3).length === 0 ? (
              <p className="side-empty">No suggestions right now.</p>
            ) : (
              people
                .filter(Boolean)
                .filter(
                  (person) =>
                    String(getId(person)) !== String(currentUserId)
                )
                .slice(0, 3)
                .map((person) => (
                  <div className="suggestion-row" key={getId(person)}>
                    <Avatar user={person} size="avatar-small" />

                    <div className="suggestion-details">
                      <strong>{person.name || "Member"}</strong>
                      <span>Huddle member</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleFollow(getId(person))}
                    >
                      {isFollowing(person) ? "Following" : "Follow"}
                    </button>
                  </div>
                ))
            )}
          </section>

          <div className="side-footer">
            <span>About</span>
            <i>·</i>
            <span>Privacy</span>
            <i>·</i>
            <span>Terms</span>
            <p>© 2026 huddle</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default App;
