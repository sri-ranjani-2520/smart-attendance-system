# Smart Attendance Migration

This folder contains a scalable hybrid version of your attendance system:

- `server/`: Node.js + Express API + MongoDB
- `client/public/`: JavaScript frontend for teacher and student flows
- `vision_service/`: Python + OpenCV image analysis service
- `tools/`: Python utilities such as student sample image registration

## Architecture

1. Teacher creates a QR session from the JS frontend.
2. Node backend stores the session in MongoDB and returns a short-lived student URL.
3. Student opens the QR URL, captures three images in the browser, and submits them.
4. Node backend validates the QR token and calls the Python vision service.
5. If verification succeeds, attendance is stored in MongoDB.

## Collections

- `students`
- `attendance`
- `qr_sessions`

## Important MongoDB note

Your password contains `@`, so it must be URL-encoded in the connection string:

- `Ravisri@123` becomes `Ravisri%40123`

Use a connection string like:

```text
mongodb+srv://sriranjaniramanathan_db_user:Ravisri%40123@cluster1.q99wd2c.mongodb.net/smart_attendance?retryWrites=true&w=majority&appName=Cluster1
```

## Setup

### 1. Backend

```powershell
cd mdp\mdp_final\server
npm install
npm run dev
```

### 2. Vision service

```powershell
cd mdp\mdp_final\vision_service
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

### 3. Open the app

Visit:

```text
http://localhost:5000
```

## Seed student reference images

Right now the system reuses your existing `ref_imgs/` folder from the repo root. Add one image per student:

```text
ref_imgs/25BEC1417.jpg
ref_imgs/25BCE1542.jpg
```

Create student documents in MongoDB with matching `regNo` values. If a student document is missing, the API can still fall back to `REFERENCE_IMAGE_DIR/<regNo>.jpg`.

## Student Image Import

Student sample images should now be added offline through the tools folder instead of through the UI.

Import images from an external folder like this:

```powershell
cd smart_attendance
python tools/import_student_images.py --source-dir C:\path\to\external\images
```

Rules:

- each image filename should be the student's registration number
- supported formats: `.jpg`, `.jpeg`, `.png`, `.webp`
- imported images are copied into:
  - `ref_imgs/`
  - `server/ref_imgs/`

To replace existing images:

```powershell
python tools/import_student_images.py --source-dir C:\path\to\external\images --overwrite
```

## What is scaffolded now

- QR session creation and expiry
- attendance duplicate protection
- attendance dashboard and CSV export
- JS teacher and student pages
- Python image verification API using OpenCV heuristics

## Next improvements

- stronger blink detection with facial landmarks
- student registration UI
- attendance dashboard and export
- Render deployment files

## Manual Render deploy

For a no-Blueprint setup, deploy these three services manually on Render:

### 1. Python vision service

- Type: Web Service
- Root directory: `smart_attendance/vision_service`
- Build command: `pip install -r requirements.txt`
- Start command: `python app.py`

This service exposes image verification for blink, movement, and face matching.

### 2. Node backend API

- Type: Web Service
- Root directory: `smart_attendance/server`
- Build command: `npm install`
- Start command: `npm start`

Set these environment variables:

- `MONGODB_URI`
- `VISION_SERVICE_URL=https://<your-python-service>.onrender.com`
- `APP_BASE_URL=https://<your-static-frontend>.onrender.com`
- `QR_INTERVAL_SECONDS=3`
- `QR_VALIDITY_SECONDS=60`
- `REFERENCE_IMAGE_DIR=ref_imgs`

When the backend is deployed with Render `Root Directory = server`, the reference images must be available inside `server/ref_imgs`.

The QR code uses `APP_BASE_URL`, so this must point to the deployed student-facing frontend URL.

### 3. Static frontend

- Type: Static Site
- Root directory: `smart_attendance/client/public`
- Build command: leave empty
- Publish directory: `.`

Before deploying the static site, update [client/public/config.js](./client/public/config.js) so `API_BASE_URL` points to your deployed Node backend URL.

Example:

```js
window.APP_CONFIG = {
  API_BASE_URL: "https://smart-attendance-api.onrender.com"
};
```

## Recommended deploy order

1. Deploy the Python vision service.
2. Deploy the Node backend and set `VISION_SERVICE_URL`.
3. Deploy the static frontend and note its public URL.
4. Update the Node backend `APP_BASE_URL` to the static frontend URL.
5. Open the teacher page from the static frontend and generate QR codes for student phones.
