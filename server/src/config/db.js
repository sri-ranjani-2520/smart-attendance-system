import mongoose from "mongoose";
import { env } from "./env.js";

export async function connectToDatabase() {
  if (!env.mongoUri) {
    throw new Error("MONGODB_URI is missing. Add it to smart_attendance/.env");
  }

  await mongoose.connect(env.mongoUri, {
    dbName: "smart_attendance"
  });
}

