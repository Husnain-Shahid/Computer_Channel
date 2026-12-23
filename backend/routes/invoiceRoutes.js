const express = require('express');
const Invoice = require('../models/Invoice');
const { authenticate, authorize } = require('../middleware/auth');
const { assertValidObjectId } = require('../utils/validationSchemas');

const router = express.Router();

// GET /api/invoices/:orderId - Customer (own only -> 404 otherwise) or Admin
router.get('/:orderId', authenticate, authorize('customer', 'admin'), async (req, res, next) => {
  try {
    assertValidObjectId(req.params.orderId, 'Invoice');
    const query =
      req.user.role === 'admin'
        ? { order: req.params.orderId }
        : { order: req.params.orderId, user: req.user._id };

    const invoice = await Invoice.findOne(query);
    if (!invoice) {
      return res.status(404).json({ error: 'Invoice not found' });
    }
    return res.json({ invoice });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
