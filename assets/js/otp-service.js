/**
 * Dịch vụ gửi mã OTP 6 số qua Email cho đăng ký truyền thống (Client-side bằng EmailJS)
 * Hướng dẫn lấy key miễn phí (200 email/tháng) tại https://www.emailjs.com/ trong file HUONG_DAN_CAI_DAT.md
 */
export const EMAILJS_CONFIG = {
  PUBLIC_KEY: "YOUR_EMAILJS_PUBLIC_KEY",
  SERVICE_ID: "YOUR_EMAILJS_SERVICE_ID",
  TEMPLATE_ID: "YOUR_EMAILJS_TEMPLATE_ID"
};

let currentOtp = null;
let currentOtpEmail = null;
let otpExpiresAt = 0;

export function isEmailJsConfigured() {
  return (
    EMAILJS_CONFIG.PUBLIC_KEY !== "YOUR_EMAILJS_PUBLIC_KEY" &&
    EMAILJS_CONFIG.SERVICE_ID !== "YOUR_EMAILJS_SERVICE_ID" &&
    EMAILJS_CONFIG.TEMPLATE_ID !== "YOUR_EMAILJS_TEMPLATE_ID"
  );
}

export async function sendRegistrationOtp(email) {
  if (!isEmailJsConfigured()) {
    throw new Error(
      "Chưa cấu hình EmailJS trong assets/js/otp-service.js. Vui lòng xem HUONG_DAN_CAI_DAT.md hoặc dùng nút Đăng ký nhanh bằng Google (không cần OTP)."
    );
  }
  if (!window.emailjs) {
    throw new Error("Thư viện EmailJS chưa được tải.");
  }

  const code = String(Math.floor(100000 + Math.random() * 900000));
  window.emailjs.init({ publicKey: EMAILJS_CONFIG.PUBLIC_KEY });

  await window.emailjs.send(EMAILJS_CONFIG.SERVICE_ID, EMAILJS_CONFIG.TEMPLATE_ID, {
    to_email: email,
    otp_code: code,
    app_name: "Thi Online"
  });

  currentOtp = code;
  currentOtpEmail = email.toLowerCase();
  otpExpiresAt = Date.now() + 5 * 60 * 1000; // Hết hạn sau 5 phút
  return true;
}

export function verifyRegistrationOtp(email, inputCode) {
  if (!currentOtp || !currentOtpEmail) {
    return { ok: false, message: "Bạn chưa gửi mã OTP." };
  }
  if (Date.now() > otpExpiresAt) {
    return { ok: false, message: "Mã OTP đã hết hạn (5 phút). Vui lòng gửi lại." };
  }
  if (email.toLowerCase() !== currentOtpEmail) {
    return { ok: false, message: "Email không khớp với email đã nhận OTP." };
  }
  if (String(inputCode).trim() !== currentOtp) {
    return { ok: false, message: "Mã OTP không chính xác." };
  }
  return { ok: true };
}
