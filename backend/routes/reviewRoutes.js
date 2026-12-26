const express = require('express');
const { z } = require('zod');
const Review = require('../models/Review');
const Product = require('../models/Product');
const { authenticate, authorize } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { assertValidObjectId, objectIdString } = require('../utils/validationSchemas');

const router = express.Router();

const createReviewSchema = z
  .object({
    productId: objectIdString,
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().min(2).max(1000)
  })
  .strict();

const updateReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5).optional(),
    comment: z.string().trim().min(2).max(1000).optional()
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Provide rating or comment to update'
  });

// GET /api/reviews/product/:productId - Public (only approved, not hidden)
router.get('/product/:productId', async (req, res, next) => {
  try {
    assertValidObjectId(req.params.productId, 'Product');
    const reviews = await Review.find({
      product: req.params.productId,
      isApproved: true,
      isHidden: false
    })
      .populate('user', 'name')
      .sort({ createdAt: -1 });

    res.json({ reviews });
  } catch (err) {
    next(err);
  }
});

// POST /api/reviews - Customer only (one review per product per user)
router.post(
  '/',
  authenticate,
  authorize('customer'),
  validate(createReviewSchema),
  async (req, res, next) => {
    try {
      const { productId, rating, comment } = req.body;
      const product = await Product.findOne({ _id: productId, isActive: { $ne: false } }).web();
      if (!product) {
        return res.status(404).json({ error: 'Product not found' });
      }

      const existing = await Review.findOne({ product: product._id, user: req.user._id });
      if (existing) {
        return res.status(409).json({ error: 'You have already reviewed this product' });
      }

      const review = await Review.create({
        product: product._id,
        user: req.user._id,
        rating,
        comment,
        isApproved: false,
        isHidden: false
      });

      return res.status(201).json({ review });
    } catch (err) {
      return next(err);
    }
  }
);

// PUT /api/reviews/:id - Customer (own only -> 404) or Admin
router.put(
  '/:id',
  authenticate,
  authorize('customer', 'admin'),
  validate(updateReviewSchema),
  async (req, res, next) => {
    try {
      assertValidObjectId(req.params.id, 'Review');
      const query =
        req.user.role === 'admin'
          ? { _id: req.params.id }
          : { _id: req.params.id, user: req.user._id };

      const review = await Review.findOne(query);
      if (!review) {
        return res.status(404).json({ error: 'Review not found' });
      }

      if (req.body.rating !== undefined) review.rating = req.body.rating;
      if (req.body.comment !== undefined) review.comment = req.body.comment;
      await review.save();

      return res.json({ review });
    } catch (err) {
      return next(err);
    }
  }
);

// DELETE /api/reviews/:id - Customer (own only -> 404) or Admin
router.delete(
  '/:id',
  authenticate,
  authorize('customer', 'admin'),
  async (req, res, next) => {
    try {
      assertValidObjectId(req.params.id, 'Review');
      const query =
        req.user.role === 'admin'
          ? { _id: req.params.id }
          : { _id: req.params.id, user: req.user._id };

      const deleted = await Review.findOneAndDelete(query);
      if (!deleted) {
        return res.status(404).json({ error: 'Review not found' });
      }
      return res.json({ message: 'Review deleted' });
    } catch (err) {
      return next(err);
    }
  }
);

module.exports = router;
