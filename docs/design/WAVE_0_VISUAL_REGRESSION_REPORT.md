# Wave 0 · Visual regression

Đối chiếu bộ ảnh khóa Indigo 1.0.0 tại DASH-001, BRAND-001, CAT-002 và OVL-015. Before dùng dev lúc mở Wave 0, After dùng nhánh Wave 0. Hai bản app dùng chung dữ liệu API synthetic trong test browser. Ở 1440×900 dùng ảnh frame đã khóa. Kích thước khác render HTML đã khóa bằng Chromium.

| Cấu hình | Phương thức |
| --- | --- |
| 1440×900, 1366×768, 1280×800, 1024×768, 768×900, 390×844 | Viewport Chromium, locale vi-VN |
| Zoom 125% | Hồ sơ Chromium với zoom thật. Đo DPR và chiều rộng CSS. |

Mỗi nhóm có Before, Design Reference, After và diff giữa Design Reference với After. Dùng hình so sánh cùng assertion về viewport, focus và vị trí menu. Nhãn nghiệp vụ, bố cục KPI hiện hữu và native control có sai khác so với prototype. CI chụp Dashboard, menu dòng và dialog ở các viewport, lưu ảnh và trace theo run.

## Kết quả đối chiếu

Chromium 156.0.8078.79 tạo 28 bộ Before/Reference/After/Diff. Sáu viewport gốc và zoom 125% có giá trị DPR 1,25 và chiều rộng CSS 1093 px. Bốn route/frame pilot có độ rộng trang bằng viewport ở After. Ở 1440 px thanh điều hướng 224 px và topbar 66 px. Ở 1024 px thanh điều hướng 204 px, 768 px mở bằng drawer, 390 px topbar 58 px. Kiểm tra trực quan ở 1440 px cho thấy footer biểu mẫu danh mục chuyển xuống dưới nội dung và modal Brand giữ footer có đường phân tách độc lập.

Phần thân Dashboard, các nhãn nghiệp vụ tiếng Anh trong app và dữ liệu test khác mẫu của prototype. Các bố cục nghiệp vụ chi tiết thuộc các wave module. Hình Before của shell và bảng tại mobile giữ trạng thái sidebar tự mở của bản dev. Để chụp được dialog Before ở mobile, test đóng sidebar trước khi mở form.

Bằng chứng ảnh gốc, ảnh diff và JSON kích thước nằm trong gói LOCEN_Wave_0_Visual_Evidence.zip bàn giao cùng PR #97. Ảnh khóa không được ghi đè.
