# Report_Ai_automatic

## Văn phòng agent

Trang chính `/` là văn phòng (chỉ admin). Web báo cáo FinSight nằm ở `/report/` và mở được ngay trong văn phòng, dùng chung đăng nhập.

- Claude làm dự án chính: bấm "Giao cho Claude", copy phiếu, dán vào chat. App không điều khiển Claude.
- Thực tập sinh (Gemini Flash-Lite, dùng chung `GEMINI_API_KEY`) chỉ soạn nháp; bạn duyệt mới ghi.
- Không cần đổi lệnh build trên Render. Mã ở `Backend/office/`, test: `cd Backend && npm test`.

Nối Notion:

1. Tạo integration tại https://www.notion.so/my-integrations và thêm nó vào trang dự án (`...` → Connections).
2. Vào `/report/` → trang admin → mục API AI & Email, dán "Notion token" (cần `CONFIG_SECRET` trên Render).
3. Về văn phòng, dán link trang dự án rồi bấm "Tạo bảng Tasks".

Gemini gói miễn phí: Google được dùng nội dung gửi lên và có thể có người đọc. Đừng dán bí mật vào ô thực tập sinh.
