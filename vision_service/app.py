import base64
import hashlib
import os

import cv2
import numpy as np
from flask import Flask, jsonify, request


app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 20 * 1024 * 1024
MAX_IMAGE_DIMENSION = 960
REFERENCE_FACE_CACHE = {}

FACE_CASCADE = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)
EYE_CASCADE = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_eye.xml"
)


def preprocess_gray(image):
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(gray, (3, 3), 0)
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    return clahe.apply(gray)


def resize_if_needed(image, max_dimension=MAX_IMAGE_DIMENSION):
    height, width = image.shape[:2]
    longest_side = max(height, width)
    if longest_side <= max_dimension:
        return image

    scale = max_dimension / float(longest_side)
    new_size = (max(1, int(width * scale)), max(1, int(height * scale)))
    return cv2.resize(image, new_size, interpolation=cv2.INTER_AREA)


def decode_image(data_url):
    if "," not in data_url:
        raise ValueError("Invalid base64 image")

    encoded = data_url.split(",", 1)[1]
    raw = base64.b64decode(encoded)
    image = np.frombuffer(raw, dtype=np.uint8)
    frame = cv2.imdecode(image, cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError("Unable to decode image")
    return resize_if_needed(frame)


def detect_primary_face_from_gray(gray):
    if gray is None or gray.size == 0:
        return None

    detection_settings = [
        {"scaleFactor": 1.12, "minNeighbors": 5, "minSize": (80, 80)},
        {"scaleFactor": 1.08, "minNeighbors": 4, "minSize": (72, 72)},
        {"scaleFactor": 1.05, "minNeighbors": 3, "minSize": (64, 64)},
    ]

    faces = []
    for settings in detection_settings:
        faces = FACE_CASCADE.detectMultiScale(gray, **settings)
        if len(faces) > 0:
            break

    if len(faces) == 0:
        return None

    faces = sorted(faces, key=lambda face: face[2] * face[3], reverse=True)
    return faces[0]


def detect_primary_face(image):
    if image is None or image.size == 0:
        return None
    return detect_primary_face_from_gray(preprocess_gray(image))


def face_center(face):
    x, y, w, h = face
    return (x + w / 2.0, y + h / 2.0)


def face_movement(face_a, face_b):
    center_a = face_center(face_a)
    center_b = face_center(face_b)
    return float(np.linalg.norm(np.array(center_a) - np.array(center_b)))


def blink_detected_from_gray(gray, face):
    x, y, w, h = face
    upper_face_height = max(h // 2, 1)
    roi = gray[y : y + upper_face_height, x : x + w]
    eyes = EYE_CASCADE.detectMultiScale(
        roi,
        scaleFactor=1.05,
        minNeighbors=3,
        minSize=(14, 14),
    )
    return len(eyes) <= 1, len(eyes)


def crop_face(image, face):
    x, y, w, h = face
    cropped = image[y : y + h, x : x + w]
    if cropped is None or cropped.size == 0:
        raise ValueError("Invalid face crop")
    return cv2.resize(cropped, (160, 160), interpolation=cv2.INTER_AREA)


def get_cached_reference_crop(reg_no, reference_image_data):
    cache_key = f"{reg_no}:{hashlib.sha1(reference_image_data.encode('utf-8')).hexdigest()[:16]}"
    cached_crop = REFERENCE_FACE_CACHE.get(cache_key)
    if cached_crop is not None:
        return cached_crop

    reference_image = decode_image(reference_image_data)
    reference_gray = preprocess_gray(reference_image)
    reference_face = detect_primary_face_from_gray(reference_gray)
    if reference_face is None:
        raise ValueError("Reference image does not contain a clear face")

    reference_crop = crop_face(reference_image, reference_face)
    REFERENCE_FACE_CACHE[cache_key] = reference_crop

    if len(REFERENCE_FACE_CACHE) > 128:
        oldest_key = next(iter(REFERENCE_FACE_CACHE))
        REFERENCE_FACE_CACHE.pop(oldest_key, None)

    return reference_crop


def compare_faces(reference_image, captured_image):
    reference_gray = preprocess_gray(reference_image)
    captured_gray = preprocess_gray(captured_image)

    orb = cv2.ORB_create(900)
    kp1, des1 = orb.detectAndCompute(reference_gray, None)
    kp2, des2 = orb.detectAndCompute(captured_gray, None)
    if des1 is None or des2 is None:
        orb_score = 0.0
    else:
        matcher = cv2.BFMatcher(cv2.NORM_HAMMING)
        matches = matcher.knnMatch(des1, des2, k=2)
        good_matches = []
        for pair in matches:
            if len(pair) != 2:
                continue
            first, second = pair
            if first.distance < 0.78 * second.distance:
                good_matches.append(first)

        keypoint_floor = max(min(len(kp1), len(kp2)), 1)
        orb_score = min(len(good_matches) / max(keypoint_floor * 0.35, 12), 1.0)

    ref_hist = cv2.calcHist([reference_gray], [0], None, [64], [0, 256])
    cap_hist = cv2.calcHist([captured_gray], [0], None, [64], [0, 256])
    cv2.normalize(ref_hist, ref_hist)
    cv2.normalize(cap_hist, cap_hist)
    hist_similarity = cv2.compareHist(ref_hist, cap_hist, cv2.HISTCMP_CORREL)
    hist_score = float(max(0.0, min((hist_similarity + 1.0) / 2.0, 1.0)))

    absolute_diff = cv2.absdiff(reference_gray, captured_gray)
    diff_score = 1.0 - float(np.mean(absolute_diff) / 255.0)
    diff_score = max(0.0, min(diff_score, 1.0))

    score = (0.5 * orb_score) + (0.3 * hist_score) + (0.2 * diff_score)
    return {
        "score": float(score),
        "orbScore": float(orb_score),
        "histScore": float(hist_score),
        "diffScore": float(diff_score),
    }


@app.errorhandler(Exception)
def handle_exception(exc):
    return jsonify({"verified": False, "reason": f"Vision service internal error: {exc}"}), 500


@app.post("/verify")
def verify():
    payload = request.get_json(force=True)

    reg_no = payload.get("regNo", "").strip().upper()
    reference_image_data = payload.get("referenceImageData", "")
    image_payloads = payload.get("images", [])

    if not reg_no or not reference_image_data or len(image_payloads) != 3:
        return jsonify(
            {
                "verified": False,
                "reason": "regNo, referenceImageData and 3 images are required",
            }
        ), 400

    try:
        frames = [decode_image(image_data) for image_data in image_payloads]
    except Exception as exc:
        return jsonify({"verified": False, "reason": f"Image decode failed: {exc}"}), 400

    frame_grays = [preprocess_gray(frame) for frame in frames]
    faces = [detect_primary_face_from_gray(gray) for gray in frame_grays]
    if any(face is None for face in faces):
        return jsonify({"verified": False, "reason": "No face detected in one or more images"}), 400

    movement_1 = face_movement(faces[0], faces[1])
    movement_2 = face_movement(faces[1], faces[2])
    if movement_1 < 10 and movement_2 < 10:
        return jsonify(
            {
                "verified": False,
                "reason": "Move your head slightly during capture",
                "movementScores": [movement_1, movement_2],
            }
        ), 400

    blink_results = [blink_detected_from_gray(gray, face) for gray, face in zip(frame_grays, faces)]
    blinks = [result[0] for result in blink_results]
    eye_counts = [result[1] for result in blink_results]
    eyes_open_detected = any(count >= 2 for count in eye_counts)
    blink_state_detected = any(blinks)
    if not blink_state_detected and not (min(eye_counts) <= 1 and max(eye_counts) >= 2):
        return jsonify(
            {
                "verified": False,
                "reason": "Blink during capture",
                "blinks": blinks,
                "eyeCounts": eye_counts,
            }
        ), 400

    try:
        reference_crop = get_cached_reference_crop(reg_no, reference_image_data)
        captured_crop = crop_face(frames[2], faces[2])
    except Exception as exc:
        return jsonify({"verified": False, "reason": f"Face crop failed: {exc}"}), 400

    comparison = compare_faces(reference_crop, captured_crop)
    score = comparison["score"]

    if score < 0.22:
        return jsonify(
            {
                "verified": False,
                "reason": "Face mismatch / proxy suspected",
                "score": score,
                "blinks": blinks,
                "movementScores": [movement_1, movement_2],
                "eyeCounts": eye_counts,
                "comparison": comparison,
            }
        ), 400

    return jsonify(
        {
            "verified": True,
            "score": score,
            "blinks": blinks,
            "eyeCounts": eye_counts,
            "movementScores": [movement_1, movement_2],
            "comparison": comparison,
            "eyesOpenDetected": eyes_open_detected,
        }
    )


@app.get("/health")
def health():
    return jsonify({"ok": True})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
