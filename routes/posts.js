const express = require('express');
const router = express.Router();
const Post = require('../models/Post');
const Comment = require('../models/Comment');
const { protect, optionalAuth } = require('../middleware/authMiddleware');

// GET all posts (public) - supports search & tag filter
router.get('/', optionalAuth, async (req, res) => {
  try {
    const filter = {};
    if (req.query.tag) filter.tags = req.query.tag;
    if (req.query.search) filter.title = { $regex: req.query.search, $options: 'i' };
    if (req.query.author) filter.author = req.query.author;

    const posts = await Post.find(filter)
      .populate('author', 'name avatar')
      .sort({ createdAt: -1 });

    const postsWithCounts = await Promise.all(posts.map(async (post) => {
      const commentCount = await Comment.countDocuments({ post: post._id });
      return {
        ...post.toObject(),
        commentCount,
        likeCount: post.likes.length,
        isLiked: req.user ? post.likes.some(id => id.toString() === req.user._id.toString()) : false
      };
    }));

    res.json({ success: true, count: postsWithCounts.length, data: postsWithCounts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET single post with comments
router.get('/:id', optionalAuth, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id).populate('author', 'name avatar bio');
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });

    const comments = await Comment.find({ post: post._id })
      .populate('author', 'name avatar')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      data: {
        ...post.toObject(),
        likeCount: post.likes.length,
        isLiked: req.user ? post.likes.some(id => id.toString() === req.user._id.toString()) : false,
        comments
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST create post
router.post('/', protect, async (req, res) => {
  try {
    const { title, content, coverImage, tags } = req.body;
    if (!title || !content) return res.status(400).json({ success: false, message: 'Title and content required' });

    const post = await Post.create({
      author: req.user._id,
      title,
      content,
      coverImage,
      tags: tags || []
    });

    const populated = await post.populate('author', 'name avatar');
    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// PUT update post (only author)
router.put('/:id', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
    if (post.author.toString() !== req.user._id.toString())
      return res.status(403).json({ success: false, message: 'Not authorized to edit this post' });

    const { title, content, coverImage, tags } = req.body;
    if (title) post.title = title;
    if (content) post.content = content;
    if (coverImage !== undefined) post.coverImage = coverImage;
    if (tags) post.tags = tags;

    await post.save();
    res.json({ success: true, data: post });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE post (only author)
router.delete('/:id', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });
    if (post.author.toString() !== req.user._id.toString())
      return res.status(403).json({ success: false, message: 'Not authorized to delete this post' });

    await Comment.deleteMany({ post: post._id });
    await post.deleteOne();
    res.json({ success: true, message: 'Post deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST like/unlike a post
router.post('/:id/like', protect, async (req, res) => {
  try {
    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });

    const userId = req.user._id.toString();
    const alreadyLiked = post.likes.some(id => id.toString() === userId);

    if (alreadyLiked) {
      post.likes = post.likes.filter(id => id.toString() !== userId);
    } else {
      post.likes.push(req.user._id);
    }
    await post.save();

    res.json({ success: true, likeCount: post.likes.length, isLiked: !alreadyLiked });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ===== COMMENTS =====

// POST add comment
router.post('/:id/comments', protect, async (req, res) => {
  try {
    const { text } = req.body;
    if (!text || !text.trim()) return res.status(400).json({ success: false, message: 'Comment cannot be empty' });

    const post = await Post.findById(req.params.id);
    if (!post) return res.status(404).json({ success: false, message: 'Post not found' });

    const comment = await Comment.create({ post: req.params.id, author: req.user._id, text });
    const populated = await comment.populate('author', 'name avatar');
    res.status(201).json({ success: true, data: populated });
  } catch (err) {
    res.status(400).json({ success: false, message: err.message });
  }
});

// DELETE comment (only comment author)
router.delete('/:postId/comments/:commentId', protect, async (req, res) => {
  try {
    const comment = await Comment.findById(req.params.commentId);
    if (!comment) return res.status(404).json({ success: false, message: 'Comment not found' });
    if (comment.author.toString() !== req.user._id.toString())
      return res.status(403).json({ success: false, message: 'Not authorized to delete this comment' });

    await comment.deleteOne();
    res.json({ success: true, message: 'Comment deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
