import {
  db, collection, query, where, orderBy, limit, addDoc, getDocs, onSnapshot, serverTimestamp
} from "./firebase-config.js";
import { escapeHtml, showToast } from "./utils.js";

/**
 * Widget Chat nổi ở góc dưới bên phải (chỉ hiện trên web thường, tự động ẩn trong môi trường SEB)
 * Cho phép HSSV nhắn tin với Giáo viên/Admin và gửi tin nhắn, hình ảnh, file tài liệu (< 450KB).
 */
export function initChatWidget({ currentUser, userProfile }) {
  const isSEB = /SEB|SafeExamBrowser/i.test(navigator.userAgent);
  if (isSEB || !currentUser) return;

  // Tránh tạo trùng
  if (document.getElementById("floating-chat-fab")) return;

  const fab = document.createElement("button");
  fab.id = "floating-chat-fab";
  fab.className = "chat-fab";
  fab.innerHTML = `💬 <span>Trao đổi với ${userProfile.role === "student" ? "Giáo viên" : "Học sinh"}</span>`;

  const box = document.createElement("div");
  box.id = "floating-chat-box";
  box.className = "chat-box hidden";
  box.innerHTML = `
    <div class="chat-header">
      <span>💬 Kênh trao đổi</span>
      <button type="button" id="chat-close-btn" style="background:none; border:none; color:white; font-size:1.1rem; cursor:pointer;">✕</button>
    </div>
    <div style="padding:0.5rem 0.65rem; border-bottom:1px solid var(--border); background:var(--surface);">
      <select id="chat-peer-select" class="form-control" style="padding:0.4rem 0.6rem; font-size:0.84rem;">
        <option value="">Đang tải danh sách...</option>
      </select>
    </div>
    <div class="chat-messages" id="chat-messages">
      <div style="text-align:center; color:var(--text-muted); font-size:0.84rem; margin-top:2rem;">
        Chọn người nhận ở trên để bắt đầu trò chuyện.
      </div>
    </div>
    <form class="chat-input-bar" id="chat-send-form">
      <label for="chat-file-input" title="Gửi ảnh hoặc tài liệu (< 450KB)" style="cursor:pointer; padding:0.35rem 0.5rem; border:1px solid var(--border); border-radius:6px; font-size:0.9rem;">📎</label>
      <input type="file" id="chat-file-input" class="hidden" />
      <input type="text" id="chat-text-input" class="form-control" placeholder="Nhập tin nhắn..." style="padding:0.45rem 0.7rem; font-size:0.86rem;" />
      <button type="submit" class="btn btn-primary btn-sm">Gửi</button>
    </form>
  `;

  document.body.appendChild(fab);
  document.body.appendChild(box);

  let unsubMessages = null;
  let currentRoomId = null;

  fab.addEventListener("click", async () => {
    box.classList.toggle("hidden");
    if (!box.classList.contains("hidden")) {
      await loadPeers();
    }
  });

  box.querySelector("#chat-close-btn").addEventListener("click", () => {
    box.classList.add("hidden");
  });

  async function loadPeers() {
    const select = box.querySelector("#chat-peer-select");
    const usersSnap = await getDocs(collection(db, "users"));
    const allUsers = usersSnap.docs.map((d) => d.data()).filter((u) => u.uid !== currentUser.uid);

    const peers = userProfile.role === "student"
      ? allUsers.filter((u) => u.role === "teacher" || u.role === "admin")
      : allUsers;

    if (peers.length === 0) {
      select.innerHTML = `<option value="">Chưa có người dùng để nhắn</option>`;
      return;
    }

    select.innerHTML = `<option value="">-- Chọn người để nhắn tin --</option>` + peers.map((p) => {
      const roleTag = p.role === "admin" ? "Admin" : p.role === "teacher" ? "GV" : "HSSV";
      return `<option value="${p.uid}">${escapeHtml(p.fullName || p.email)} (${roleTag})</option>`;
    }).join("");
  }

  box.querySelector("#chat-peer-select").addEventListener("change", (e) => {
    const peerUid = e.target.value;
    if (!peerUid) return;
    currentRoomId = [currentUser.uid, peerUid].sort().join("_");
    subscribeRoom(currentRoomId);
  });

  function subscribeRoom(roomId) {
    if (unsubMessages) unsubMessages();
    const msgBox = box.querySelector("#chat-messages");
    const q = query(
      collection(db, "chats", roomId, "messages"),
      orderBy("createdAt", "asc"),
      limit(60)
    );
    unsubMessages = onSnapshot(q, (snap) => {
      if (snap.empty) {
        msgBox.innerHTML = `<div style="text-align:center; color:var(--text-muted); font-size:0.83rem; margin-top:2rem;">Chưa có tin nhắn nào. Hãy gửi lời chào!</div>`;
        return;
      }
      msgBox.innerHTML = snap.docs.map((d) => {
        const m = d.data();
        const isMine = m.senderUid === currentUser.uid;
        let attachmentHtml = "";
        if (m.fileData && m.fileName) {
          if (m.fileType && m.fileType.startsWith("image/")) {
            attachmentHtml = `<div style="margin-top:0.35rem;"><img src="${m.fileData}" alt="${escapeHtml(m.fileName)}" style="max-width:100%; border-radius:6px;" /></div>`;
          } else {
            attachmentHtml = `<div style="margin-top:0.35rem;"><a href="${m.fileData}" download="${escapeHtml(m.fileName)}" style="text-decoration:underline; font-weight:600;">📄 ${escapeHtml(m.fileName)}</a></div>`;
          }
        }
        return `
          <div class="chat-msg ${isMine ? "mine" : "theirs"}">
            <div style="font-size:0.72rem; opacity:0.78; margin-bottom:0.15rem;">${escapeHtml(m.senderName || "")}</div>
            ${m.text ? `<div>${escapeHtml(m.text)}</div>` : ""}
            ${attachmentHtml}
          </div>
        `;
      }).join("");
      msgBox.scrollTop = msgBox.scrollHeight;
    });
  }

  box.querySelector("#chat-send-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!currentRoomId) {
      showToast("Vui lòng chọn người nhận trước khi gửi.", "warning");
      return;
    }
    const textEl = box.querySelector("#chat-text-input");
    const text = textEl.value.trim();
    if (!text) return;
    textEl.value = "";
    await addDoc(collection(db, "chats", currentRoomId, "messages"), {
      senderUid: currentUser.uid,
      senderName: userProfile.fullName || currentUser.email,
      text,
      createdAt: serverTimestamp()
    });
  });

  box.querySelector("#chat-file-input").addEventListener("change", (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!currentRoomId) {
      showToast("Vui lòng chọn người nhận trước khi gửi tệp.", "warning");
      e.target.value = "";
      return;
    }
    if (file.size > 450 * 1024) {
      showToast("Tệp đính kèm quá lớn (tối đa 450KB).", "warning");
      e.target.value = "";
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      await addDoc(collection(db, "chats", currentRoomId, "messages"), {
        senderUid: currentUser.uid,
        senderName: userProfile.fullName || currentUser.email,
        text: "",
        fileName: file.name,
        fileType: file.type,
        fileData: reader.result,
        createdAt: serverTimestamp()
      });
      e.target.value = "";
    };
    reader.readAsDataURL(file);
  });
}
