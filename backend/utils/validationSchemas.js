const mongoose = require('mongoose');
const { z } = require('zod');
const AppError = require('./AppError');
const { isValidPhone, normalizePhone, validatePasswordStrength } = require('./password');

function assertValidObjectId(id, label = 'Resource') {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(`${label} not found`, 404);
  }
}

const objectIdString = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), {
  message: 'Invalid ID format'
});

const strongPasswordSchema = z.string().superRefine((val, ctx) => {
  const err = validatePasswordStrength(val);
  if (err) {
    ctx.addIssue({ code: 'custom', message: err });
  }
});

const phoneSchema = z
  .string()
  .trim()
  .transform((val) => normalizePhone(val))
  .refine((val) => isValidPhone(val), {
    message: 'Please provide a valid Pakistani or international phone number'
  });

const shippingAddressSchema = z
  .object({
    street: z.string().trim().min(2).max(200),
    city: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().max(20).optional().default(''),
    country: z.string().trim().min(2).max(100).optional().default('Pakistan'),
    phone: phoneSchema.optional()
  })
  .strict();

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

module.exports = {
  assertValidObjectId,
  objectIdString,
  strongPasswordSchema,
  phoneSchema,
  shippingAddressSchema,
  escapeRegex
};

