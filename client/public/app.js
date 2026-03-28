const slots = ["A1", "A2", "B1", "B2", "C1", "C2", "D1", "D2", "E1", "E2", "F1", "F2", "G1", "G2"];
const apiBaseUrl = (window.APP_CONFIG?.API_BASE_URL || "").replace(/\/$/, "");
const qrRefreshMs = Number(window.APP_CONFIG?.QR_REFRESH_SECONDS || 5) * 1000;

function withApiBase(url) {
  if (!url.startsWith("/")) {
    return url;
  }

  return apiBaseUrl ? `${apiBaseUrl}${url}` : url;
}

function setStatus(element, message, type = "") {
  if (!element) {
    return;
  }

  element.textContent = message;
  element.className = `status ${type}`.trim();
}

async function requestJson(url, options = {}) {
  const response = await fetch(withApiBase(url), options);
  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data;
}

function initTeacherPage() {
  const form = document.getElementById("teacher-form");
  if (!form) {
    return;
  }

  const dateInput = document.getElementById("date");
  const slotSelect = document.getElementById("slot");
  const status = document.getElementById("teacher-status");
  const qrSection = document.getElementById("qr-section");
  const qrImage = document.getElementById("qr-image");
  const studentUrl = document.getElementById("student-url");
  const expiry = document.getElementById("expiry");
  let refreshTimer = null;

  dateInput.value = new Date().toISOString().slice(0, 10);
  slotSelect.innerHTML = slots.map((slot) => `<option value="${slot}">${slot}</option>`).join("");

  async function generateQr() {
    setStatus(status, "Generating QR session...");

    try {
      const data = await requestJson("/api/teacher/session", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          date: dateInput.value,
          slot: slotSelect.value
        })
      });

      qrImage.src = data.qrDataUrl;
      studentUrl.textContent = data.studentUrl;
      expiry.textContent = `Expires at: ${new Date(data.expiresAt).toLocaleString()}`;
      qrSection.classList.remove("hidden");
      setStatus(status, "QR ready. Students can scan it now.", "success");

      if (refreshTimer) {
        window.clearTimeout(refreshTimer);
      }

      refreshTimer = window.setTimeout(() => {
        generateQr();
      }, qrRefreshMs);
    } catch (error) {
      setStatus(status, error.message, "error");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await generateQr();
  });

  dateInput.addEventListener("change", () => {
    form.requestSubmit();
  });

  slotSelect.addEventListener("change", () => {
    form.requestSubmit();
  });

  form.requestSubmit();
}

function initStudentPage() {
  const form = document.getElementById("student-form");
  if (!form) {
    return;
  }

  const params = new URLSearchParams(window.location.search);
  const token = params.get("token") || "";
  const date = params.get("date") || "";
  const slot = params.get("slot") || "";

  const status = document.getElementById("student-status");
  const meta = document.getElementById("student-meta");
  const regNoInput = document.getElementById("regNo");
  const video = document.getElementById("video");
  const canvas = document.getElementById("capture-canvas");
  const startCameraButton = document.getElementById("start-camera");
  const captureButton = document.getElementById("capture-image");
  const submitButton = document.getElementById("submit-attendance");
  const captureCount = document.getElementById("capture-count");
  const previewList = document.getElementById("preview-list");

  const capturedImages = [];
  meta.textContent = `Date: ${date || "Not set"} | Slot: ${slot || "Not set"} | Token: ${token || "Missing"}`;

  async function validateQr() {
    if (!token || !date || !slot) {
      setStatus(status, "Open this page from the generated QR link.", "error");
      return;
    }

    try {
      await requestJson(`/api/student/validate?token=${encodeURIComponent(token)}&date=${encodeURIComponent(date)}&slot=${encodeURIComponent(slot)}`);
      setStatus(status, "QR validated. Start camera and capture 3 images.");
    } catch (error) {
      setStatus(status, error.message, "error");
    }
  }

  function refreshPreview() {
    captureCount.textContent = `Captured: ${capturedImages.length} / 3`;
    previewList.innerHTML = capturedImages
      .map((image, index) => `<div class="preview-card"><img src="${image}" alt="Capture ${index + 1}" /><p class="small">Image ${index + 1}</p></div>`)
      .join("");
  }

  function captureFrameAsJpeg() {
    const maxWidth = 640;
    const scale = Math.min(1, maxWidth / (video.videoWidth || maxWidth));
    const targetWidth = Math.max(320, Math.round((video.videoWidth || 640) * scale));
    const targetHeight = Math.max(240, Math.round((video.videoHeight || 480) * scale));

    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, targetWidth, targetHeight);
    return canvas.toDataURL("image/jpeg", 0.82);
  }

  startCameraButton.addEventListener("click", async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        },
        audio: false
      });
      video.srcObject = stream;
      setStatus(status, "Camera started. Capture three images with a blink and slight head movement.");
    } catch (error) {
      setStatus(status, `Camera error: ${error.message}`, "error");
    }
  });

  captureButton.addEventListener("click", () => {
    if (!video.srcObject) {
      setStatus(status, "Start the camera first.", "error");
      return;
    }

    if (capturedImages.length >= 3) {
      setStatus(status, "Three images already captured.", "error");
      return;
    }

    capturedImages.push(captureFrameAsJpeg());
    refreshPreview();

    if (capturedImages.length < 3) {
      setStatus(status, `Image ${capturedImages.length} captured. Capture ${3 - capturedImages.length} more.`);
    } else {
      setStatus(status, "Three images captured. Verify attendance now.", "success");
    }
  });

  submitButton.addEventListener("click", async () => {
    if (capturedImages.length !== 3) {
      setStatus(status, "Capture all 3 images before verification.", "error");
      return;
    }

    if (!regNoInput.value.trim()) {
      setStatus(status, "Enter registration number.", "error");
      return;
    }

    setStatus(status, "Verifying attendance...");

    try {
      const data = await requestJson("/api/student/attendance", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          regNo: regNoInput.value.trim(),
          token,
          date,
          slot,
          images: capturedImages
        })
      });

      setStatus(status, data.message, "success");
    } catch (error) {
      setStatus(status, error.message, "error");
    }
  });

  validateQr();
}

function buildAttendanceQuery() {
  const date = document.getElementById("attendance-date")?.value || "";
  const slot = document.getElementById("attendance-slot")?.value || "";
  const regNo = document.getElementById("attendance-regno")?.value.trim() || "";
  const params = new URLSearchParams();

  if (date) {
    params.set("date", date);
  }

  if (slot) {
    params.set("slot", slot);
  }

  if (regNo) {
    params.set("regNo", regNo);
  }

  return params.toString();
}

function renderAttendanceTable(records) {
  if (!records.length) {
    return '<p class="small">No attendance records found for the selected filters.</p>';
  }

  const rows = records
    .map(
      (record) => `
        <tr>
          <td>${record.regNo || ""}</td>
          <td>${record.date || ""}</td>
          <td>${record.slot || ""}</td>
          <td>${record.timestamp ? new Date(record.timestamp).toLocaleString() : ""}</td>
          <td>${typeof record.verificationScore === "number" ? record.verificationScore.toFixed(3) : ""}</td>
        </tr>
      `
    )
    .join("");

  return `
    <table>
      <thead>
        <tr>
          <th>Reg No</th>
          <th>Date</th>
          <th>Slot</th>
          <th>Marked At</th>
          <th>Score</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `;
}

function initAttendancePage() {
  const form = document.getElementById("attendance-filter-form");
  if (!form) {
    return;
  }

  const slotSelect = document.getElementById("attendance-slot");
  const status = document.getElementById("attendance-status");
  const tableWrap = document.getElementById("attendance-table-wrap");
  const exportButton = document.getElementById("export-attendance");

  slotSelect.innerHTML += slots.map((slot) => `<option value="${slot}">${slot}</option>`).join("");

  async function loadAttendance() {
    setStatus(status, "Loading attendance records...");

    try {
      const query = buildAttendanceQuery();
      const data = await requestJson(`/api/attendance${query ? `?${query}` : ""}`);
      tableWrap.innerHTML = renderAttendanceTable(data.records || []);
      setStatus(status, `${data.count || 0} record(s) loaded.`, "success");
    } catch (error) {
      tableWrap.innerHTML = "";
      setStatus(status, error.message, "error");
    }
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    await loadAttendance();
  });

  exportButton.addEventListener("click", () => {
    const query = buildAttendanceQuery();
    window.location.href = withApiBase(`/api/attendance/export${query ? `?${query}` : ""}`);
  });

  loadAttendance();
}

function initAddStudentPage() {
  const form = document.getElementById("add-student-form");
  if (!form) {
    return;
  }

  const regNoInput = document.getElementById("add-student-regno");
  const nameInput = document.getElementById("add-student-name");
  const video = document.getElementById("add-student-video");
  const canvas = document.getElementById("add-student-canvas");
  const startCameraButton = document.getElementById("add-student-start-camera");
  const captureButton = document.getElementById("add-student-capture");
  const saveButton = document.getElementById("add-student-save");
  const status = document.getElementById("add-student-status");
  const preview = document.getElementById("add-student-preview");

  let capturedImage = "";

  function renderPreview() {
    preview.innerHTML = capturedImage
      ? `<div class="preview-card"><img src="${capturedImage}" alt="Student sample" /><p class="small">Captured sample image</p></div>`
      : "";
  }

  function captureStudentSample() {
    const maxWidth = 720;
    const scale = Math.min(1, maxWidth / (video.videoWidth || maxWidth));
    const targetWidth = Math.max(360, Math.round((video.videoWidth || 720) * scale));
    const targetHeight = Math.max(270, Math.round((video.videoHeight || 540) * scale));

    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, targetWidth, targetHeight);
    return canvas.toDataURL("image/jpeg", 0.9);
  }

  startCameraButton.addEventListener("click", async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: "user"
        },
        audio: false
      });
      video.srcObject = stream;
      setStatus(status, "Camera started. Capture one clear front-facing image.");
    } catch (error) {
      setStatus(status, `Camera error: ${error.message}`, "error");
    }
  });

  captureButton.addEventListener("click", () => {
    if (!video.srcObject) {
      setStatus(status, "Start the camera first.", "error");
      return;
    }

    capturedImage = captureStudentSample();
    renderPreview();
    setStatus(status, "Sample image captured. Save student when ready.", "success");
  });

  saveButton.addEventListener("click", async () => {
    if (!regNoInput.value.trim()) {
      setStatus(status, "Enter registration number.", "error");
      return;
    }

    if (!capturedImage) {
      setStatus(status, "Capture a sample image first.", "error");
      return;
    }

    setStatus(status, "Saving student sample...");

    try {
      const data = await requestJson("/api/admin/students/register", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          regNo: regNoInput.value.trim(),
          name: nameInput.value.trim(),
          image: capturedImage
        })
      });

      setStatus(status, data.message, "success");
    } catch (error) {
      setStatus(status, error.message, "error");
    }
  });
}

initTeacherPage();
initStudentPage();
initAttendancePage();
initAddStudentPage();
