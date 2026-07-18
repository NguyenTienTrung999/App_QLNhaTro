-- Run this SQL in Supabase Dashboard SQL Editor
-- Tạo bảng settings lưu cấu hình riêng cho từng chủ trọ

CREATE TABLE IF NOT EXISTS settings (
    owner_id TEXT PRIMARY KEY,
    data JSONB NOT NULL DEFAULT '{}'
);

-- Insert default settings for existing admin accounts
INSERT INTO settings (owner_id, data)
SELECT id, '{"appName":"Hương Xuân","appLogo":"/logo_nhatro.jpeg","ownerName":"NGUYEN TIEN TRUNG","bankAccountNumber":"4606062005","bankName":"Techcombank","qrImageUrl":"https://img.vietqr.io/image/VCB-1234567890-compact2.png","defaultElectricityPrice":3500,"defaultWaterPrice":15000,"defaultInternetPrice":100000,"defaultCleaningPrice":30000,"defaultBillingDay":5,"invoiceSmsTemplate":"Chào [TenKhach], nhà trọ [TenNhaTro] thông báo tiền phòng [Phong] tháng [Thang] là [TongTien]đ. Chi tiết hóa đơn: [LinkHoaDon]. Vui lòng thanh toán trước ngày [NgayHan]. Xin cảm ơn!","reminderSmsTemplate":"Nhắc nhở đóng tiền: Phòng [Phong] hiện vẫn còn dư nợ [ConNo]đ của kỳ tháng [Thang]. Vui lòng thanh toán sớm để tránh phát sinh phí trễ hạn. Xin cảm ơn!","paymentDueDays":5,"maxAllowedDebt":5000000}')
FROM accounts
WHERE id NOT IN (SELECT owner_id FROM settings);
