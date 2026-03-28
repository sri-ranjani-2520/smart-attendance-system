import base64
import os

import cv2
import numpy as np
from flask import Flask, jsonify, request


app = Flask(__name__)

FACE_CASCADE = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
)
EYE_CASCADE = cv2.CascadeClassifier(
    cv2.data.haarcascades + "haarcascade_eye.xml"
)


def decode_image(data_url):
    if "," not in data_url:
        raise ValueError("Invalid base64 image")

    encoded = data_url.split(",", 1)[1]
    raw = base64.b64decode(encoded)
    image = np.frombuffer(raw, dtype=np.uint8)
    frame = cv2.imdecode(image, cv2.IMREAD_COLOR)
    if frame is None:
        raise ValueError("Unable to decode image")
    return frame


def detect_primary_face(image):
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    faces = FACE_CASCADE.detectMultiScale(
        gray,
        scaleFactor=1.2,
        minNeighbors=5,
        minSize=(90, 90),
    )
    if len(faces) == 0:
        return None

    faces = sorted(faces, key=lambda face: face[2] * face[3], reverse=True)
    return faces[0]


def face_center(face):
    x, y, w, h = face
    return (x + w / 2.0, y + h / 2.0)


def face_movement(face_a, face_b):
    center_a = face_center(face_a)
    center_b = face_center(face_b)
    return float(np.linalg.norm(np.array(center_a) - np.array(center_b)))


def blink_detected(image, face):
    x, y, w, h = face
    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    roi = gray[y : y + h, x : x + w]
    eyes = EYE_CASCADE.detectMultiScale(
        roi,
        scaleFactor=1.1,
        minNeighbors=6,
        minSize=(18, 18),
    )
    return len(eyes) < 2


def crop_face(image, face):
    x, y, w, h = face
    cropped = image[y : y + h, x : x + w]
    return cv2.resize(cropped, (200, 200))


def compare_faces(reference_image, captured_image):
    orb = cv2.ORB_create(1000)
    _kp1, des1 = orb.detectAndCompute(reference_image, None)
    _kp2, des2 = orb.detectAndCompute(captured_image, None)

    if des1 is None or des2 is None:
        return 0.0

    matcher = cv2.BFMatcher(cv2.NORM_HAMMING, crossCheck=True)
    matches = matcher.match(des1, des2)
    if not matches:
        return 0.0

    good_matches = [match for match in matches if match.distance < 55]
    score = min(len(good_matches) / 40.0, 1.0)
    return float(score)


@app.post("/verify")
def verify():
    payload = request.get_json(force=True)

    reg_no = payload.get("regNo", "").strip().upper()
    reference_image_path = payload.get("referenceImagePath", "")
    image_payloads = payload.get("images", [])

    if not reg_no or not reference_image_path or len(image_payloads) != 3:
        return jsonify(
            {
                "verified": False,
                "reason": "regNo, referenceImagePath and 3 images are required",
            }
        ), 400

    if not os.path.exists(reference_image_path):
        return jsonify(
            {
                "verified": False,
                "reason": f"Student reference image not found for {reg_no}",
            }
        ), 404

    try:
        frames = [decode_image(image_data) for image_data in image_payloads]
    except Exception as exc:
        return jsonify({"verified": False, "reason": f"Image decode failed: {exc}"}), 400

    faces = [detect_primary_face(frame) for frame in frames]
    if any(face is None for face in faces):
        return jsonify({"verified": False, "reason": "No face detected in one or more images"}), 400

    movement_1 = face_movement(faces[0], faces[1])
    movement_2 = face_movement(faces[1], faces[2])
    if movement_1 < 18 and movement_2 < 18:
        return jsonify(
            {
                "verified": False,
                "reason": "Move your head slightly during capture",
                "movementScores": [movement_1, movement_2],
            }
        ), 400

    blinks = [blink_detected(frame, face) for frame, face in zip(frames, faces)]
    if not any(blinks):
        return jsonify(
            {
                "verified": False,
                "reason": "Blink during capture",
                "blinks": blinks,
            }
        ), 400

    reference_image = cv2.imread(reference_image_path)
    reference_face = detect_primary_face(reference_image) if reference_image is not None else None
    if reference_face is None:
        return jsonify(
            {
                "verified": False,
                "reason": "Reference image does not contain a clear face",
            }
        ), 400

    reference_crop = crop_face(reference_image, reference_face)
    captured_crop = crop_face(frames[2], faces[2])
    score = compare_faces(reference_crop, captured_crop)

    if score < 0.35:
        return jsonify(
            {
                "verified": False,
                "reason": "Face mismatch / proxy suspected",
                "score": score,
                "blinks": blinks,
                "movementScores": [movement_1, movement_2],
            }
        ), 400

    return jsonify(
        {
            "verified": True,
            "score": score,
            "blinks": blinks,
            "movementScores": [movement_1, movement_2],
        }
    )


@app.get("/health")
def health():
    return jsonify({"ok": True})


if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8000))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    app.run(host="0.0.0.0", port=port, debug=debug)
