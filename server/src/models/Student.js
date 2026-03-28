import mongoose from "mongoose";

const studentSchema = new mongoose.Schema(
  {
    regNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    name: {
      type: String,
      trim: true
    },
    referenceImagePath: {
      type: String,
      trim: true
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

export const Student = mongoose.model("Student", studentSchema);

