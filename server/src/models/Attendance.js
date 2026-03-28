import mongoose from "mongoose";

const attendanceSchema = new mongoose.Schema(
  {
    regNo: {
      type: String,
      required: true,
      uppercase: true,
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
    qrToken: {
      type: String,
      required: true,
      trim: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    verificationScore: {
      type: Number,
      default: 0
    },
    verificationDetails: {
      type: Object,
      default: {}
    }
  },
  {
    timestamps: true
  }
);

attendanceSchema.index({ regNo: 1, date: 1, slot: 1 }, { unique: true });

export const Attendance = mongoose.model("Attendance", attendanceSchema);

