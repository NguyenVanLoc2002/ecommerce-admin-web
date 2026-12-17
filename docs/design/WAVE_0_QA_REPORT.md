# Wave 0 · QA sau merge

PR #97 đã merge vào dev tại f9cadcf342b3d3507c97712ac85adb4436aee976. Bản kiểm tra bổ sung chạy trên branch Foundation tách từ commit đó. Kết quả mới nhất gắn với commit của PR bổ sung.

| Cổng | Phạm vi và bằng chứng |
| --- | --- |
| Lint, typecheck, production build | npm run lint, npm run typecheck, npm run build. CI kiểm tra bản cài sạch theo lockfile. |
| Vitest | Suite hiện có, thêm UTC, offset dương/âm, LocalDateTime có phần thập phân và LocalDate. Chạy thêm với TZ=America/Los_Angeles để tránh false pass do trùng UTC. |
| Chromium và axe | Ca cũ và regression cho Sidebar, DataTable, Drawer, Modal, ConfirmDialog, form Thương hiệu. Kiểm menu mở lên trên, click/Enter, Escape, Tab và Shift+Tab, trả focus ở mỗi lớp. |
| Footer dài | Fixture dùng Modal và Drawer thật, 3 nút tiếng Việt tại 390×844, 844×390 và native Chromium zoom 125% (DPR 1,25). Đo cả overflow ngang/dọc và cuộn nội dung độc lập. Fixture chỉ phục vụ E2E. |
| Visual regression | So pixel trực tiếp ảnh app với hai vùng crop từ DASH-001 nguyên gốc ở 1440×900. Chỉ đo các vùng nền tảng có thể đối chiếu khớp nội dung và dữ liệu. |
| Backend và liên repo | CI dùng Backend theo ci/backend-ref với dữ liệu tổng hợp. Commerce integration giữ luồng thật và gate missing fixture. |
| Preview | Bản build Admin Web cùng nội dung source PR, nối Backend cách ly và tài khoản test. Quyền cổng preview theo chủ sở hữu Cloud. |

## Nguồn ảnh

HTML và ZIP Indigo 1.0.0 khớp SHA-256. Hai PNG trong e2e/references lấy từ locen-indigo-batch-06/evidence/frame-reference/001-DASH-001.webp trong ZIP. Crop brandbar từ x=0, y=0, 224×66 và divider từ x=0, y=65, 1400×2. CI dùng ngưỡng 380 pixel cho brandbar để dung nạp raster font và logo, và 0 pixel cho divider. Ảnh mới, ảnh chuẩn và diff được lưu để chủ dự án đối chiếu. Ảnh ứng dụng không được dùng để tái tạo ảnh chuẩn.

Các khác biệt như nội dung KPI của Dashboard, dữ liệu vận hành, nhóm được phép và thứ tự nội dung của từng module nằm ngoài cổng hai vùng Foundation. Chưa ghi nhận chấp thuận mới cho những sai biệt đó. Visual theo từng frame Catalog ở tất cả viewport là cổng riêng của Wave 1.

## Mốc chuyển wave

Bản gốc để lại hai lỗi dùng chung cần sửa trước Wave 1. Footer modal không tự xuống dòng và datetime ISO không timezone lấy múi giờ từ trình duyệt. Bản rà soát cũng bổ sung khôi phục focus khi action trong menu mở dialog, và cô lập drawer phía dưới khi Modal còn mở. Ngữ nghĩa UTC đối chiếu Backend DateTimeUtils, Java DTO LocalDateTime và quy ước ISO trong docs/api/api-common.md. Date-only giữ ngày lịch và không hiện giờ. Serialization request giữ hàm riêng.

Issue #94 tiếp tục chờ Foundation bổ sung được review và merge. Admin #65 và Backend #171 đang mở. Quick Edit Product có kiểm soát đồng thời và reset return policy RET-P103 vẫn theo hợp đồng Backend riêng.

## Ổn định suite sau lượt CI đầu

Dùng full Chromium cho ca native zoom để trình duyệt áp dụng cấu hình profile. Chromium headless shell bỏ qua cấu hình này. Ca Customer cập nhật selector theo nhãn xác nhận mới và nạp module route lazy trước khi đếm thời gian chờ kết quả. Hai điều chỉnh nằm trong test và không đổi hành vi nghiệp vụ.
