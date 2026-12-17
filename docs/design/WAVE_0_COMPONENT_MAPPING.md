# Wave 0 · Component mapping

Đối chiếu Design Baseline Indigo 1.0.0, chỉ mục 205 ảnh FRAME_INDEX.csv, DESIGN_TO_CODE_MAPPING.csv và audit PR #91. Route, form ID, quyền và API sử dụng source hiện hữu.

| Phân loại | Component | Ánh xạ |
| --- | --- | --- |
| REFACTOR | Token, font, icon, breakpoint, lớp nổi | shared/styles và tailwind.config.ts. Be Vietnam Pro Latin, Latin Extended và Vietnamese, license OFL. Tiếp tục dùng icon Lucide. |
| REFACTOR | App Shell, sidebar, mobile navigation, topbar, breadcrumb, menu tài khoản | shared/components/layout. Nhóm và route thật từ navigation.ts. Quyền STAFF/ADMIN/SUPER_ADMIN và scope giữ tồn dùng điều kiện sẵn có. |
| REFACTOR | Button, icon button, Input/Search, Select, Textarea, Checkbox | Dùng màu semantic, focus, kích thước và trạng thái pending. |
| KEEP | Switch, Radio, Date/Date Range, Tooltip | Toggle, Tooltip, input native ở module. Dùng accent và focus chung. |
| KEEP | Badge/StatusBadge, Tabs, Filter Chips, TableToolbar, Pagination, Copyable ID/SKU | Giữ Badge, StatusBadge, FilterChips, TableToolbar, Pagination, CopyValueButton và tab module. |
| REFACTOR | DataTable và Row Action Menu | Bảng cuộn trong container và dòng cơ bản 56px. DropdownMenu portal với giới hạn viewport, Escape và phím mũi tên. |
| REFACTOR | Modal, Drawer, ConfirmDialog, Filter Drawer | useDialogFocus dùng chung. Scroll lock theo stack, footer tách khỏi body cuộn. |
| REFACTOR | PageHeader, 403/404, Toast | Type scale, màu và lớp nổi. |
| NEW | FormFooter, display formatter | Footer trong luồng trang sản phẩm, danh mục, thuộc tính và kho. Thêm formatter số lượng, tỷ lệ và ID. |
| KEEP | Card/Panel, Alert, Skeleton, Empty/Error | Giữ component hoặc bố cục hiện hữu. Dùng token nền. |
| REPLACE | Không có | React, Tailwind, Lucide và primitive sẵn có. |
