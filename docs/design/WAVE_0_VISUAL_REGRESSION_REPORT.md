# Wave 0 · Visual regression

Đối chiếu bộ ảnh khóa Indigo 1.0.0 tại DASH-001, BRAND-001, CAT-002 và OVL-015. Before dùng dev lúc mở Wave 0, After dùng nhánh Wave 0. Hai bản app dùng chung dữ liệu API synthetic trong test browser. Ở 1440×900 dùng ảnh frame đã khóa. Kích thước khác render HTML đã khóa bằng Chromium.

| Cấu hình | Phương thức |
| --- | --- |
| 1440×900, 1366×768, 1280×800, 1024×768, 768×900, 390×844 | Viewport Chromium, locale vi-VN |
| Zoom 125% | Hồ sơ Chromium với zoom thật. Đo DPR và chiều rộng CSS. |

Mỗi nhóm có Before, Design Reference, After và diff giữa Design Reference với After. Dùng hình so sánh cùng assertion về viewport, focus và vị trí menu. Nhãn nghiệp vụ, bố cục KPI hiện hữu và native control có sai khác so với prototype. CI chụp Dashboard, menu dòng và dialog ở các viewport, lưu ảnh và trace theo run.
