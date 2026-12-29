const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  emailVerifiedAt: Date,
  sessionVersion: { type: Number, default: 0 },
  password: { type: String, required: true },
  role: { type: String, enum: ['user', 'admin', 'analyst'], default: 'user' },
  bookmarks: { type: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Promise' }], select: false },
  following: {
    type: [{
      _id: false,
      promise: { type: mongoose.Schema.Types.ObjectId, ref: 'Promise', required: true },
      since: { type: Date, required: true },
    }],
    select: false,
  },
  readThrough: { type: Date, select: false },
  avatar: { type: String },
}, { timestamps: true });

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, 10);
  next();
});

userSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

module.exports = mongoose.model('User', userSchema);
