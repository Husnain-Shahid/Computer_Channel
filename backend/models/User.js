const mongoose = require('mongoose');
const { hashPassword, comparePassword, isValidPhone, normalizePhone } = require('../utils/password');

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const addressSubSchema = new mongoose.Schema(
  {
    street: { type: String, trim: true, maxlength: 200 },
    city: { type: String, trim: true, maxlength: 100 },
    postalCode: { type: String, trim: true, maxlength: 20 },
    country: { type: String, trim: true, maxlength: 100, default: 'Pakistan' }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters'],
      maxlength: [60, 'Name must not exceed 60 characters']
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      validate: {
        validator: (val) => EMAIL_REGEX.test(val),
        message: 'Please provide a valid email address'
      }
    },
    phone: {
      type: String,
      trim: true,
      required: [
        function () {
          return this.role === 'customer';
        },
        'Phone number is required for customers'
      ],
      set: (val) => (val ? normalizePhone(val) : val),
      validate: {
        validator: function (val) {
          if (!val && this.role === 'admin') return true;
          return isValidPhone(val);
        },
        message: 'Please provide a valid Pakistani or international phone number'
      }
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      select: false
    },
    shopRole:{type:String,enum:['manager','cashier','technician','accountant','inventory']},
    role: {
      type: String,
      enum: {
        values: ['customer', 'admin'],
        message: 'Role must be customer or admin'
      },
      default: 'customer'
    },
    isActive: {
      type: Boolean,
      default: true
    },
    failedLoginAttempts: {
      type: Number,
      default: 0,
      min: 0
    },
    lockUntil: {
      type: Date,
      default: null
    },
    refreshTokenHash: {
      type: String,
      default: null,
      select: false
    },
    address: {
      type: addressSubSchema,
      default: undefined
    },
    gender: {
      type: String,
      enum: ['Male', 'Female', 'Other', 'Prefer not to say', ''],
      default: ''
    }
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.refreshTokenHash;
        delete ret.__v;
        return ret;
      }
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.refreshTokenHash;
        delete ret.__v;
        return ret;
      }
    }
  }
);

userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await hashPassword(this.password);
});

userSchema.methods.comparePassword = async function (candidatePassword) {
  return comparePassword(candidatePassword, this.password);
};

userSchema.methods.isLocked = function () {
  return Boolean(this.lockUntil && this.lockUntil.getTime() > Date.now());
};

module.exports = mongoose.model('User', userSchema, 'users');
