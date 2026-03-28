import mongoose from "mongoose";

const qrSessionSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true,
      trim: true
    },
    date: {
      type: String,
      required: true,
      trim: true
    },
    slot: {
      type: String,
      required: true,
      trim: true
    },
    intervalNumber: {
      type: Number,
      required: true
    },
    expiresAt: {
      type: Date,
      required: true
    },
    active: {
      type: Boolean,
      default: true
    }
  },
  {
    timestamps: true
  }
);

qrSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const QrSession = mongoose.model("QrSession", qrSessionSchema);

