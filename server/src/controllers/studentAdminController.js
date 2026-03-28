import path from "path";
import { mkdir, writeFile } from "fs/promises";
import { Student } from "../models/Student.js";

const serviceRoot = process.cwd();

function decodeBase64Image(dataUrl) {
  if (!dataUrl || !dataUrl.includes(",")) {
    throw new Error("Invalid student image data");
  }

  const [, encoded] = dataUrl.split(",", 2);
  return Buffer.from(encoded, "base64");
}

async function saveSampleImage(regNo, imageBuffer) {
  const targets = [
    path.resolve(serviceRoot, "ref_imgs", `${regNo}.jpg`),
    path.resolve(serviceRoot, "..", "ref_imgs", `${regNo}.jpg`)
  ];

  for (const targetPath of targets) {
    try {
      await mkdir(path.dirname(targetPath), { recursive: true });
      await writeFile(targetPath, imageBuffer);
    } catch {
      // Best-effort for the shared repo-level folder; the service-local copy is the important one.
    }
  }

  return "ref_imgs/" + `${regNo}.jpg`;
}

export async function registerStudent(req, res, next) {
  try {
    const { regNo, name, image } = req.body;

    if (!regNo || !image) {
      return res.status(400).json({ error: "regNo and image are required" });
    }

    const normalizedRegNo = regNo.trim().toUpperCase();
    const imageBuffer = decodeBase64Image(image);
    const referenceImagePath = await saveSampleImage(normalizedRegNo, imageBuffer);

    const student = await Student.findOneAndUpdate(
      { regNo: normalizedRegNo },
      {
        regNo: normalizedRegNo,
        name: name?.trim() || undefined,
        referenceImagePath,
        active: true
      },
      {
        new: true,
        upsert: true,
        setDefaultsOnInsert: true
      }
    );

    return res.status(201).json({
      message: `Student sample image saved for ${normalizedRegNo}`,
      student
    });
  } catch (error) {
    return next(error);
  }
}

