import { escapeHtml } from "./utils.js";

const TEACHER_COLORS = [
  "#2563eb", "#10b981", "#f59e0b", "#ef4444",
  "#8b5cf6", "#ec4899", "#06b6d4", "#84cc16",
  "#f97316", "#6366f1"
];

/**
 * Hiển thị Lịch tạo bài thi:
 * - role === "teacher": chỉ hiện bài thi của chính giáo viên đó với chấm màu xanh lá (#10b981)
 * - role === "admin": hiện toàn bộ chấm nhiều màu (mỗi giáo viên 1 màu) + thanh bên thông tin từng giáo viên
 */
export function renderExamCalendar({ containerId, exams, users, role, currentUid, onFilterDay }) {
  const root = document.getElementById(containerId);
  if (!root) return;

  const now = new Date();
  let viewYear = now.getFullYear();
  let viewMonth = now.getMonth();
  let selectedTeacherUid = null;
  let selectedDateStr = null;

  // Map giáo viên & màu sắc
  const teacherMap = {};
  if (role === "teacher") {
    const me = users.find((u) => u.uid === currentUid) || { uid: currentUid, fullName: "Tôi" };
    teacherMap[currentUid] = { ...me, color: "#10b981", count: 0 };
  } else {
    const creators = users.filter((u) => u.role === "teacher" || u.role === "admin");
    creators.forEach((u, idx) => {
      teacherMap[u.uid] = { ...u, color: TEACHER_COLORS[idx % TEACHER_COLORS.length], count: 0 };
    });
  }

  // Lọc bài thi theo quyền xem lịch
  const visibleExams = role === "teacher"
    ? exams.filter((e) => e.createdBy === currentUid)
    : exams;

  visibleExams.forEach((ex) => {
    if (!teacherMap[ex.createdBy]) {
      const idx = Object.keys(teacherMap).length;
      teacherMap[ex.createdBy] = {
        uid: ex.createdBy,
        fullName: ex.createdByName || "Giáo viên",
        email: "—",
        dob: "—",
        color: role === "teacher" ? "#10b981" : TEACHER_COLORS[idx % TEACHER_COLORS.length],
        count: 0
      };
    }
    teacherMap[ex.createdBy].count += 1;
  });

  function getDateKey(ts) {
    if (!ts) return null;
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }

  function render() {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const startWeekday = (firstDay.getDay() + 6) % 7; // T2 = 0

    const monthLabel = `Tháng ${viewMonth + 1}/${viewYear}`;

    const dayCells = [];
    for (let i = 0; i < startWeekday; i++) {
      dayCells.push(`<div class="cal-cell empty"></div>`);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${viewYear}-${String(viewMonth + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const dayExams = visibleExams.filter((ex) => {
        if (selectedTeacherUid && ex.createdBy !== selectedTeacherUid) return false;
        return getDateKey(ex.createdAt) === dateStr;
      });

      const dotsHtml = dayExams.map((ex) => {
        const color = teacherMap[ex.createdBy]?.color || "#10b981";
        return `<span class="cal-dot" style="background:${color};" title="${escapeHtml(ex.title)} (${escapeHtml(ex.createdByName || "")})"></span>`;
      }).join("");

      dayCells.push(`
        <div class="cal-cell ${selectedDateStr === dateStr ? "selected" : ""}" data-date="${dateStr}">
          <div class="cal-day-num">${d}</div>
          <div class="cal-dots">${dotsHtml}</div>
        </div>
      `);
    }

    const teachersList = Object.values(teacherMap);

    root.innerHTML = `
      <div class="cal-layout">
        <div class="card">
          <div class="card-header">
            <div class="card-title">📅 Lịch tạo bài thi — ${monthLabel}</div>
            <div style="display:flex; gap:0.4rem;">
              <button type="button" class="btn btn-outline btn-sm" id="cal-prev">◀ Tháng trước</button>
              <button type="button" class="btn btn-outline btn-sm" id="cal-next">Tháng sau ▶</button>
              ${(selectedTeacherUid || selectedDateStr) ? `<button type="button" class="btn btn-outline btn-sm" id="cal-reset">Bỏ lọc</button>` : ""}
            </div>
          </div>
          <div class="cal-grid" style="margin-bottom:4px;">
            <div class="cal-head">T2</div><div class="cal-head">T3</div><div class="cal-head">T4</div>
            <div class="cal-head">T5</div><div class="cal-head">T6</div><div class="cal-head">T7</div><div class="cal-head">CN</div>
          </div>
          <div class="cal-grid">${dayCells.join("")}</div>
          <div id="cal-day-exams" style="margin-top:1rem;"></div>
        </div>

        <div class="card">
          <div class="card-header">
            <div class="card-title">${role === "admin" ? "🎨 Bộ lọc Giáo viên theo màu" : "🟢 Chú thích của bạn"}</div>
          </div>
          <div style="display:grid; gap:0.55rem; max-height:420px; overflow-y:auto;">
            ${teachersList.map((t) => `
              <div class="teacher-legend-item ${selectedTeacherUid === t.uid ? "active" : ""}" data-uid="${t.uid}">
                <span class="cal-dot" style="background:${t.color}; width:14px; height:14px; margin-top:4px; flex-shrink:0;"></span>
                <div style="font-size:0.85rem;">
                  <div style="font-weight:700;">${escapeHtml(t.fullName || "Giáo viên")} (${t.count} đề)</div>
                  <div style="color:var(--text-muted); font-size:0.8rem;">Email: ${escapeHtml(t.email || "—")}</div>
                  ${t.dob ? `<div style="color:var(--text-muted); font-size:0.8rem;">Ngày sinh: ${escapeHtml(t.dob)}</div>` : ""}
                </div>
              </div>
            `).join("") || `<div style="color:var(--text-muted); font-size:0.88rem;">Chưa có dữ liệu giáo viên.</div>`}
          </div>
        </div>
      </div>
    `;

    root.querySelector("#cal-prev").addEventListener("click", () => {
      viewMonth -= 1;
      if (viewMonth < 0) { viewMonth = 11; viewYear -= 1; }
      render();
    });
    root.querySelector("#cal-next").addEventListener("click", () => {
      viewMonth += 1;
      if (viewMonth > 11) { viewMonth = 0; viewYear += 1; }
      render();
    });
    const resetBtn = root.querySelector("#cal-reset");
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        selectedTeacherUid = null;
        selectedDateStr = null;
        render();
        if (onFilterDay) onFilterDay(null);
      });
    }

    root.querySelectorAll(".teacher-legend-item").forEach((el) => {
      el.addEventListener("click", () => {
        const uid = el.dataset.uid;
        selectedTeacherUid = selectedTeacherUid === uid ? null : uid;
        render();
      });
    });

    root.querySelectorAll(".cal-cell:not(.empty)").forEach((cell) => {
      cell.addEventListener("click", () => {
        selectedDateStr = cell.dataset.date;
        render();
        renderDayExams(selectedDateStr);
      });
    });

    if (selectedDateStr) {
      renderDayExams(selectedDateStr);
    }
  }

  function renderDayExams(dateStr) {
    const box = root.querySelector("#cal-day-exams");
    if (!box) return;
    const list = visibleExams.filter((ex) => {
      if (selectedTeacherUid && ex.createdBy !== selectedTeacherUid) return false;
      return getDateKey(ex.createdAt) === dateStr;
    });
    if (list.length === 0) {
      box.innerHTML = `<div class="alert alert-info" style="margin:0;">Không có bài thi nào được tạo vào ngày ${dateStr}.</div>`;
      return;
    }
    box.innerHTML = `
      <div style="font-weight:700; font-size:0.9rem; margin-bottom:0.5rem;">Bài thi tạo ngày ${dateStr}:</div>
      <div style="display:grid; gap:0.4rem;">
        ${list.map((ex) => `
          <div style="padding:0.55rem 0.75rem; border:1px solid var(--border); border-radius:8px; display:flex; justify-content:space-between; align-items:center; font-size:0.86rem;">
            <div>
              <strong>${escapeHtml(ex.title)}</strong>
              <span class="badge badge-primary" style="margin-left:0.4rem;">${escapeHtml(ex.examKey)}</span>
            </div>
            <span style="color:var(--text-muted);">${escapeHtml(ex.createdByName || "")}</span>
          </div>
        `).join("")}
      </div>
    `;
  }

  render();
}
