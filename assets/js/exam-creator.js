import { db, addDoc, getDocs, collection, serverTimestamp } from "./firebase-config.js";
import { parseDocxFile } from "./docx-parser.js";
import { generateExamKey, getExamLink, showToast, copyText, escapeHtml } from "./utils.js";

/**
 * Tạo file cấu hình .seb (XML plist) chuẩn cho Safe Exam Browser
 * Chế độ cách ly hoàn toàn (Kiosk / New Desktop): khóa thoát màn hình, khóa phím tắt, khóa chuyển ứng dụng.
 */
export function downloadSebConfig(examTitle, examKey) {
  const startUrl = getExamLink(examKey);
  const quitUrlObj = new URL("../student/?seb_done=1", window.location.href);
  const quitUrl = quitUrlObj.toString();

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>startURL</key>
  <string>${escapeHtml(startUrl)}</string>
  <key>quitURL</key>
  <string>${escapeHtml(quitUrl)}</string>
  <key>quitURLConfirm</key>
  <true/>
  <key>allowQuit</key>
  <false/>
  <key>ignoreExitKeys</key>
  <true/>
  <key>createNewDesktop</key>
  <true/>
  <key>browserViewMode</key>
  <integer>1</integer>
  <key>mainBrowserWindowWidth</key>
  <string>100%</string>
  <key>mainBrowserWindowHeight</key>
  <string>100%</string>
  <key>showTaskBar</key>
  <false/>
  <key>showReloadButton</key>
  <false/>
  <key>browserWindowAllowReload</key>
  <false/>
  <key>allowBrowsingBackForward</key>
  <false/>
  <key>allowSwitchToApplications</key>
  <false/>
  <key>enableRightMouse</key>
  <false/>
  <key>allowSpellCheck</key>
  <false/>
  <key>allowDictionaryLookup</key>
  <false/>
  <key>enablePrintScreen</key>
  <false/>
  <key>enableAltEsc</key>
  <false/>
  <key>enableAltTab</key>
  <false/>
  <key>enableAltF4</key>
  <false/>
  <key>enableCtrlEsc</key>
  <false/>
  <key>enableEsc</key>
  <false/>
  <key>enableF1</key>
  <false/>
  <key>enableF2</key>
  <false/>
  <key>enableF3</key>
  <false/>
  <key>enableF4</key>
  <false/>
  <key>enableF5</key>
  <false/>
  <key>enableF6</key>
  <false/>
  <key>enableF7</key>
  <false/>
  <key>enableF8</key>
  <false/>
  <key>enableF9</key>
  <false/>
  <key>enableF10</key>
  <false/>
  <key>enableF11</key>
  <false/>
  <key>enableF12</key>
  <false/>
  <key>examSessionClearCookiesOnStart</key>
  <true/>
</dict>
</plist>`;
  const blob = new Blob([xml], { type: "application/seb" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `ThiOnline-${examKey}.seb`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast(`Đã tải file cấu hình ThiOnline-${examKey}.seb`, "success");
}

/**
 * Tạo file .docx mẫu sử dụng JSZip để giáo viên tải về thử nghiệm ngay
 */
export async function downloadSampleDocx() {
  if (!window.JSZip) {
    showToast("Đang tải thư viện JSZip, vui lòng thử lại sau giây lát.", "warning");
    return;
  }
  const zip = new window.JSZip();
  zip.file("[Content_Types].xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`);
  zip.folder("_rels").file(".rels", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
  const sampleLines = [
    "Câu 1: Thủ đô của nước Việt Nam là thành phố nào?",
    "A. Thành phố Hồ Chí Minh",
    "*B. Hà Nội",
    "C. Đà Nẵng",
    "D. Hải Phòng",
    "Câu 2: Kết quả của phép tính 15 x 4 bằng bao nhiêu?",
    "A. 45",
    "B. 50",
    "C. 60",
    "D. 65",
    "Đáp án: C",
    "Câu 3: Ngôn ngữ nào chạy trực tiếp trên trình duyệt web để tạo tương tác?",
    "A. Python",
    "B. JavaScript",
    "C. C++",
    "D. Java",
    "Đáp án: B"
  ];
  const paras = sampleLines.map((line) => `<w:p><w:r><w:t>${escapeHtml(line)}</w:t></w:r></w:p>`).join("");
  zip.folder("word").file("document.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${paras}</w:body>
</w:document>`);

  const blob = await zip.generateAsync({ type: "blob" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "De_Thi_Mau_ThiOnline.docx";
  a.click();
  URL.revokeObjectURL(a.href);
  showToast("Đã tải file đề mẫu .docx!", "success");
}

/**
 * Khởi tạo widget tạo đề thi từ .docx trong một container
 */
export async function initExamCreator({ containerId, currentUser, userProfile, onExamPublished }) {
  const root = document.getElementById(containerId);
  if (!root) return;

  let parsedQuestions = [];
  let coursesList = [];

  try {
    const snap = await getDocs(collection(db, "courses"));
    coursesList = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    if (userProfile.role === "teacher") {
      coursesList = coursesList.filter((c) => c.createdBy === currentUser.uid);
    }
  } catch (e) {
    console.error(e);
  }

  root.innerHTML = `
    <div class="grid-2" style="align-items:start;">
      <div class="card">
        <div class="card-header">
          <div class="card-title">1. Tải lên file đề thi (.docx)</div>
          <button type="button" id="ec-sample-btn" class="btn btn-outline btn-sm">⬇ Tải file .docx mẫu</button>
        </div>

        <div class="alert alert-info" style="font-size:0.84rem;">
          Hệ thống tự động quét câu hỏi và đáp án từ file Word (<code>.docx</code>) không cần AI API. Bắt buộc chọn <strong>Khóa học / Môn học</strong> để thí sinh nhìn thấy bài thi trong khóa học.
        </div>

        <div class="form-group">
          <label class="form-label">Chọn Khóa học / Môn học (Bắt buộc)</label>
          <select id="ec-course" class="form-control" required>
            <option value="">-- Chọn khóa học --</option>
            ${coursesList.map((c) => `<option value="${c.id}" data-name="${escapeHtml(c.name)}" data-year="${escapeHtml(c.year || "")}">${escapeHtml(c.name)} (${escapeHtml(c.year || "2026")})</option>`).join("")}
          </select>
        </div>

        <div class="form-group">
          <label class="form-label">Tên bài thi</label>
          <input type="text" id="ec-title" class="form-control" placeholder="VD: Kiểm tra giữa kỳ I - Giải tích" required />
        </div>

        <div class="grid-2">
          <div class="form-group">
            <label class="form-label">Môn học</label>
            <input type="text" id="ec-subject" class="form-control" placeholder="VD: Toán học" value="Tổng hợp" />
          </div>
          <div class="form-group">
            <label class="form-label">Thời gian làm bài (phút)</label>
            <input type="number" id="ec-duration" class="form-control" min="1" max="300" value="45" />
          </div>
        </div>

        <div class="form-group">
          <label class="form-label">Chọn file Word (.docx)</label>
          <input type="file" id="ec-file" class="form-control" accept=".docx" />
        </div>

        <div class="form-group" style="background:var(--bg); padding:0.9rem; border-radius:8px; border:1px solid var(--border); display:grid; gap:0.65rem;">
          <label style="display:flex; align-items:flex-start; gap:0.65rem; cursor:pointer;">
            <input type="checkbox" id="ec-seb" checked style="margin-top:0.25rem; width:18px; height:18px;" />
            <div>
              <div style="font-weight:700; color:var(--secondary);">🛡️ Bật chế độ Safe Exam Browser (SEB)</div>
              <div style="font-size:0.82rem; color:var(--text-muted);">
                Yêu cầu thí sinh tải ứng dụng SEB và file <code>.seb</code> để cách ly hoàn toàn khi thi.
              </div>
            </div>
          </label>
          <label style="display:flex; align-items:flex-start; gap:0.65rem; cursor:pointer;">
            <input type="checkbox" id="ec-show-answers" style="margin-top:0.25rem; width:18px; height:18px;" />
            <div>
              <div style="font-weight:700; color:var(--secondary);">👁️ Cho phép xem đáp án chi tiết sau khi nộp</div>
              <div style="font-size:0.82rem; color:var(--text-muted);">
                Nếu tắt (mặc định), thí sinh chỉ xem được điểm và số câu đúng (VD: 25/40). Có thể bật lại sau.
              </div>
            </div>
          </label>
        </div>

        <button type="button" id="ec-publish-btn" class="btn btn-primary" style="width:100%;" disabled>
          Xuất bản bài thi &amp; Tạo Key
        </button>

        <div id="ec-result-box" class="alert alert-success hidden" style="margin-top:1rem;"></div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="card-title">2. Xem trước câu hỏi đã quét (<span id="ec-q-count">0</span>)</div>
          <button type="button" id="ec-add-manual" class="btn btn-outline btn-sm">+ Thêm câu thủ công</button>
        </div>
        <div id="ec-preview-list" style="max-height:580px; overflow-y:auto; display:grid; gap:0.85rem;">
          <div style="color:var(--text-muted); text-align:center; padding:2rem 1rem;">
            Chưa có câu hỏi nào. Hãy tải lên file <code>.docx</code> hoặc bấm "Thêm câu thủ công".
          </div>
        </div>
      </div>
    </div>
  `;

  const fileInput = document.getElementById("ec-file");
  const publishBtn = document.getElementById("ec-publish-btn");
  const previewList = document.getElementById("ec-preview-list");
  const qCountEl = document.getElementById("ec-q-count");
  const resultBox = document.getElementById("ec-result-box");

  document.getElementById("ec-sample-btn").addEventListener("click", downloadSampleDocx);

  function renderPreview() {
    qCountEl.textContent = parsedQuestions.length;
    publishBtn.disabled = parsedQuestions.length === 0;
    if (parsedQuestions.length === 0) {
      previewList.innerHTML = `<div style="color:var(--text-muted); text-align:center; padding:2rem 1rem;">Chưa có câu hỏi nào.</div>`;
      return;
    }

    previewList.innerHTML = parsedQuestions.map((q, idx) => `
      <div style="border:1px solid var(--border); border-radius:8px; padding:0.9rem; background:var(--bg);">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:0.5rem;">
          <strong>Câu ${idx + 1} ${q.needsReview ? '<span class="badge badge-warning">Kiểm tra đáp án</span>' : ''}</strong>
          <div style="display:flex; gap:0.4rem; align-items:center;">
            <label style="font-size:0.82rem; font-weight:600;">Đáp án đúng:</label>
            <select class="ec-correct-select form-control" data-idx="${idx}" style="width:auto; padding:0.2rem 0.5rem; font-size:0.85rem;">
              ${["A", "B", "C", "D"].map((l) => `<option value="${l}" ${q.correct === l ? "selected" : ""}>${l}</option>`).join("")}
            </select>
            <button type="button" class="btn btn-outline btn-sm ec-del-q" data-idx="${idx}" style="color:var(--danger);">Xóa</button>
          </div>
        </div>
        <div style="font-size:0.92rem; font-weight:500; margin-bottom:0.5rem;">${escapeHtml(q.question)}</div>
        <div style="display:grid; gap:0.25rem; font-size:0.85rem; color:var(--text-muted);">
          ${q.options.map((opt, oIdx) => {
            const letter = ["A", "B", "C", "D"][oIdx];
            const isCorrect = q.correct === letter;
            return `<div style="${isCorrect ? 'color:var(--success); font-weight:700;' : ''}">${letter}. ${escapeHtml(opt)}</div>`;
          }).join("")}
        </div>
      </div>
    `).join("");

    previewList.querySelectorAll(".ec-correct-select").forEach((sel) => {
      sel.addEventListener("change", (e) => {
        const i = parseInt(e.target.dataset.idx, 10);
        parsedQuestions[i].correct = e.target.value;
        parsedQuestions[i].needsReview = false;
        renderPreview();
      });
    });

    previewList.querySelectorAll(".ec-del-q").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        const i = parseInt(e.target.dataset.idx, 10);
        parsedQuestions.splice(i, 1);
        renderPreview();
      });
    });
  }

  fileInput.addEventListener("change", async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const titleInput = document.getElementById("ec-title");
      if (!titleInput.value.trim()) {
        titleInput.value = file.name.replace(/\.docx$/i, "");
      }
      parsedQuestions = await parseDocxFile(file);
      if (parsedQuestions.length === 0) {
        showToast("Không tìm thấy câu hỏi trắc nghiệm hợp lệ trong file .docx.", "warning");
      } else {
        showToast(`Đã quét thành công ${parsedQuestions.length} câu hỏi!`, "success");
      }
      renderPreview();
    } catch (err) {
      showToast("Lỗi đọc file .docx: " + err.message, "error");
    }
  });

  document.getElementById("ec-add-manual").addEventListener("click", () => {
    const qText = prompt("Nhập nội dung câu hỏi:");
    if (!qText) return;
    const a = prompt("Đáp án A:") || "Đáp án A";
    const b = prompt("Đáp án B:") || "Đáp án B";
    const c = prompt("Đáp án C:") || "Đáp án C";
    const d = prompt("Đáp án D:") || "Đáp án D";
    const correct = (prompt("Đáp án đúng (A, B, C hoặc D):") || "A").trim().toUpperCase();
    parsedQuestions.push({
      number: parsedQuestions.length + 1,
      question: qText,
      options: [a, b, c, d],
      correct: ["A", "B", "C", "D"].includes(correct) ? correct : "A",
      needsReview: false
    });
    renderPreview();
  });

  publishBtn.addEventListener("click", async () => {
    const courseSelect = document.getElementById("ec-course");
    const courseId = courseSelect.value;
    const selectedOpt = courseSelect.options[courseSelect.selectedIndex];
    const courseName = selectedOpt ? selectedOpt.dataset.name || "" : "";
    const courseYear = selectedOpt ? selectedOpt.dataset.year || "" : "";
    const title = document.getElementById("ec-title").value.trim();
    const subject = document.getElementById("ec-subject").value.trim() || "Tổng hợp";
    const durationMinutes = parseInt(document.getElementById("ec-duration").value, 10) || 45;
    const sebEnabled = document.getElementById("ec-seb").checked;
    const showAnswers = document.getElementById("ec-show-answers").checked;

    if (!courseId) {
      showToast("Vui lòng chọn Khóa học / Môn học cho bài thi!", "warning");
      return;
    }
    if (!title) {
      showToast("Vui lòng nhập tên bài thi!", "warning");
      return;
    }

    publishBtn.disabled = true;
    publishBtn.textContent = "Đang lưu bài thi...";
    try {
      const examKey = generateExamKey(8);
      const cleanQuestions = parsedQuestions.map((q) => ({
        question: q.question,
        options: q.options,
        correct: q.correct
      }));

      await addDoc(collection(db, "exams"), {
        courseId,
        courseName,
        courseYear,
        title,
        subject,
        durationMinutes,
        sebEnabled,
        showAnswers,
        examKey,
        questions: cleanQuestions,
        createdBy: currentUser.uid,
        createdByName: userProfile.fullName || currentUser.email,
        createdByRole: userProfile.role,
        createdAt: serverTimestamp()
      });

      const link = getExamLink(examKey);
      resultBox.classList.remove("hidden");
      resultBox.innerHTML = `
        <div style="font-weight:700; margin-bottom:0.4rem;">✅ Xuất bản bài thi thành công!</div>
        <div style="font-size:0.88rem; margin-bottom:0.5rem;">Mã Key: <strong style="font-size:1rem;">${examKey}</strong></div>
        <div style="font-size:0.85rem; word-break:break-all; margin-bottom:0.75rem;">Link làm bài: <a href="${link}" target="_blank" style="text-decoration:underline;">${link}</a></div>
        <div style="display:flex; gap:0.5rem; flex-wrap:wrap;">
          <button type="button" class="btn btn-primary btn-sm" id="ec-copy-link">📋 Copy Link thi</button>
          <button type="button" class="btn btn-outline btn-sm" id="ec-copy-key">🔑 Copy Key</button>
          ${sebEnabled ? `<button type="button" class="btn btn-outline btn-sm" id="ec-dl-seb">🛡️ Download Config (.seb)</button>` : ""}
        </div>
      `;

      document.getElementById("ec-copy-link").addEventListener("click", () => copyText(link, "Đã copy Link bài thi!"));
      document.getElementById("ec-copy-key").addEventListener("click", () => copyText(examKey, "Đã copy mã Key!"));
      if (sebEnabled) {
        document.getElementById("ec-dl-seb").addEventListener("click", () => downloadSebConfig(title, examKey));
      }

      showToast("Đã tạo bài thi mới!", "success");
      if (onExamPublished) onExamPublished();
    } catch (err) {
      showToast("Lỗi khi lưu bài thi: " + err.message, "error");
    } finally {
      publishBtn.disabled = false;
      publishBtn.textContent = "Xuất bản bài thi & Tạo Key";
    }
  });
}
