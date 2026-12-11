/**
 * Bộ quét file .docx tự động tạo câu hỏi trắc nghiệm (Không cần AI API)
 * Hỗ trợ:
 * - Câu 1: / Câu 1. / 1.
 * - Đáp án A. B. C. D. (cùng dòng hoặc xuống dòng)
 * - Nhận diện đáp án đúng qua:
 *   1) Gạch chân (<u>) hoặc In đậm (<strong>/<b>) vào chữ cái A/B/C/D
 *   2) Dấu sao *A. hoặc [x] A.
 *   3) Dòng "Đáp án: A" / "Đáp án đúng: B" ngay dưới câu hỏi
 *   4) Bảng/danh sách đáp án ở cuối file (VD: 1.A 2.B 3.C hoặc 1-A, 2-B)
 */

export async function parseDocxFile(file) {
  if (!window.mammoth) {
    throw new Error("Thư viện đọc file Word (Mammoth.js) chưa được tải.");
  }
  const arrayBuffer = await file.arrayBuffer();
  const result = await window.mammoth.convertToHtml({ arrayBuffer });
  const html = result.value || "";
  return parseHtmlToQuestions(html);
}

function stripTags(html) {
  const div = document.createElement("div");
  div.innerHTML = html;
  return (div.textContent || div.innerText || "").replace(/\u00a0/g, " ").trim();
}

function detectHighlightedOption(htmlLine) {
  // Kiểm tra nếu chữ cái A, B, C, D nằm trong thẻ <u> hoặc <strong>/<b> riêng biệt
  const match = htmlLine.match(/<(u|strong|b)[^>]*>\s*([A-D])\s*[\.\)]?\s*<\/\1>/i);
  if (match) return match[2].toUpperCase();
  return null;
}

export function parseHtmlToQuestions(html) {
  const container = document.createElement("div");
  container.innerHTML = html;

  // Tách các đoạn văn bản từ <p>, <li>, <tr>
  const rawBlocks = [];
  container.querySelectorAll("p, li, tr").forEach((el) => {
    if (el.tagName === "TR") {
      const cells = Array.from(el.querySelectorAll("td, th")).map((c) => c.textContent.trim());
      if (cells.length >= 2) {
        rawBlocks.push({ text: cells.join(" "), html: el.innerHTML });
      }
      return;
    }
    const text = (el.textContent || "").replace(/\u00a0/g, " ").trim();
    if (text) {
      rawBlocks.push({ text, html: el.innerHTML });
    }
  });

  const questions = [];
  const globalAnswerMap = {};
  let currentQ = null;
  let inAnswerSection = false;

  const qStartRegex = /^(?:Câu|Bài|Question)\s*(\d+)\s*[:\.\)]\s*(.*)$/i;
  const numStartRegex = /^(\d+)\s*[\.\)]\s+(.+)$/;
  const inlineAnswerRegex = /^(?:Đáp\s*án(?:\s*đúng)?|DA|Key)\s*[:\-]\s*([A-D])/i;
  const answerSectionHeaderRegex = /^(?:ĐÁP\s*ÁN|BẢNG\s*ĐÁP\s*ÁN|KEY)\s*[:\-]?$/i;

  for (let i = 0; i < rawBlocks.length; i++) {
    const { text, html: blockHtml } = rawBlocks[i];

    if (answerSectionHeaderRegex.test(text)) {
      inAnswerSection = true;
      continue;
    }

    // Nếu đang ở phần bảng đáp án cuối file: "1.A 2.B" hoặc "1-A" hoặc "Câu 1: A"
    if (inAnswerSection) {
      const pairs = [...text.matchAll(/(?:Câu\s*)?(\d+)\s*[\.\:\-\s]+\s*([A-D])\b/gi)];
      for (const m of pairs) {
        globalAnswerMap[parseInt(m[1], 10)] = m[2].toUpperCase();
      }
      continue;
    }

    // Kiểm tra bắt đầu câu hỏi mới
    let qMatch = text.match(qStartRegex);
    if (!qMatch && !currentQ) {
      qMatch = text.match(numStartRegex);
    } else if (!qMatch && numStartRegex.test(text)) {
      // Tránh nhầm dòng đáp án cuối file với câu hỏi nếu dòng rất ngắn dạng "1. A"
      const shortPair = text.match(/^(\d+)\s*[\.\:\-]\s*([A-D])$/i);
      if (shortPair) {
        globalAnswerMap[parseInt(shortPair[1], 10)] = shortPair[2].toUpperCase();
        continue;
      }
      qMatch = text.match(numStartRegex);
    }

    if (qMatch) {
      if (currentQ) questions.push(finalizeQuestion(currentQ));
      currentQ = {
        number: parseInt(qMatch[1], 10),
        question: qMatch[2].trim(),
        options: { A: "", B: "", C: "", D: "" },
        correct: ""
      };
      // Nếu câu hỏi có chứa luôn đáp án trên cùng dòng
      extractOptionsFromLine(currentQ, text, blockHtml);
      continue;
    }

    if (!currentQ) continue;

    // Kiểm tra dòng "Đáp án: A"
    const ansMatch = text.match(inlineAnswerRegex);
    if (ansMatch) {
      currentQ.correct = ansMatch[1].toUpperCase();
      continue;
    }

    // Kiểm tra các đáp án A, B, C, D trong dòng
    const foundOpt = extractOptionsFromLine(currentQ, text, blockHtml);
    if (!foundOpt) {
      // Nếu chưa có option nào được điền thì nối tiếp vào nội dung câu hỏi (câu hỏi nhiều dòng)
      const hasAnyOpt = Object.values(currentQ.options).some((v) => v !== "");
      if (!hasAnyOpt) {
        currentQ.question += (currentQ.question ? "\n" : "") + text;
      }
    }
  }

  if (currentQ) {
    questions.push(finalizeQuestion(currentQ));
  }

  // Áp dụng bảng đáp án cuối file (nếu có)
  questions.forEach((q, idx) => {
    const qNum = q.number || idx + 1;
    if (!q.correct && globalAnswerMap[qNum]) {
      q.correct = globalAnswerMap[qNum];
    }
    if (!q.correct) {
      q.correct = "A"; // Mặc định A nếu file chưa đánh dấu đáp án để GV chỉnh lại
      q.needsReview = true;
    }
  });

  return questions;
}

function extractOptionsFromLine(currentQ, text, blockHtml) {
  // Hỗ trợ dấu * hoặc [x] trước A/B/C/D
  const optPattern = /(?:(\*|\[x\])\s*)?([A-D])\s*[\.\)]\s+/g;
  const matches = [...text.matchAll(optPattern)];
  if (matches.length === 0) return false;

  // Nếu dòng bắt đầu bằng Câu X: ..., cắt phần trước option đầu tiên làm question
  const firstIdx = matches[0].index;
  if (firstIdx > 0 && /^(?:Câu|Bài|Question|\d+)/i.test(text)) {
    const qPart = text.slice(0, firstIdx).replace(/^(?:Câu|Bài|Question)\s*\d+\s*[:\.\)]\s*/i, "").trim();
    if (qPart) currentQ.question = qPart;
  } else if (firstIdx > 0 && currentQ.options.A === "") {
    // Có text trước option A
  }

  for (let i = 0; i < matches.length; i++) {
    const marker = matches[i][1];
    const letter = matches[i][2].toUpperCase();
    const start = matches[i].index + matches[i][0].length;
    const end = i + 1 < matches.length ? matches[i + 1].index : text.length;
    let optText = text.slice(start, end).trim();

    // Kiểm tra nếu cuối option có "(Đúng)" hoặc "*"
    if (/\(đúng\)|\*$/i.test(optText)) {
      currentQ.correct = letter;
      optText = optText.replace(/\(đúng\)|\*$/gi, "").trim();
    }
    if (marker) {
      currentQ.correct = letter;
    }
    currentQ.options[letter] = optText;
  }

  // Kiểm tra highlight trong HTML (gạch chân hoặc in đậm chữ cái đáp án)
  if (!currentQ.correct && blockHtml) {
    const hl = detectHighlightedOption(blockHtml);
    if (hl) currentQ.correct = hl;
  }

  return true;
}

function finalizeQuestion(q) {
  return {
    number: q.number,
    question: q.question.trim(),
    options: [
      q.options.A || "Đáp án A",
      q.options.B || "Đáp án B",
      q.options.C || "Đáp án C",
      q.options.D || "Đáp án D"
    ],
    correct: q.correct || "",
    needsReview: false
  };
}
