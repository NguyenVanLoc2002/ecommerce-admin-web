# LOCEN Studio Admin Indigo · Wave 0

**Trạng thái: đang kiểm tra cổng nghiệm thu.** Foundation đã triển khai trên Admin Web. Review và phê duyệt là điều kiện trước khi merge hoặc bắt đầu Wave 1.

## Nguồn

- Admin Web dev 7bcb26c69d158a4562720c84a19e80e9a3f0fd51 là mốc Before. Ba tài liệu audit khớp byte với bản khóa. [PR #91](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/pull/91)
- Backend 47c54558cf9e2016f9613aab4038fff004b0ab00 và Customer Web 0ebb1e56dd8dc5ca0a64e1e2e43ade5efaa30df8 là mốc đối chiếu nghiệp vụ từ manifest. CI Admin dùng Backend ghim ở ci/backend-ref.
- Đã kiểm SHA-256 của HTML và ZIP. Font, token, 205 frame và mapping dùng bản Indigo 1.0.0. [Design Baseline riêng tư](https://locen-studio-admin-batch-06-configuration.locnguyen2k2dev.chatgpt.site/)

## Phạm vi ảnh hưởng

AdminLayout, PageHeader, primitive, bảng và formatter ảnh hưởng các route sử dụng chúng, gồm Dashboard, Catalog, Sales, Inventory, Customers/Reviews, Marketing, Integrations, Staff và Audit. Danh sách URL hiện có lấy từ src/app/Router.tsx và src/constants/routes.ts. Các trang tạo/sửa sản phẩm, danh mục, thuộc tính và kho có footer mới trong luồng. 403 và 404 áp dụng token lỗi. Trang đăng nhập nhận font và màu từ CSS gốc.

CSS quản lý token dùng với Tailwind. Shell dùng lại profile đã có trong auth store, guard và logout hiện tại. Điều hướng dùng nhãn Việt từ baseline. Nhãn, query, validation và action nghiệp vụ trong module tiếp tục theo source.

[Component mapping](WAVE_0_COMPONENT_MAPPING.md) · [QA](WAVE_0_QA_REPORT.md) · [Visual regression](WAVE_0_VISUAL_REGRESSION_REPORT.md) · [Roadmap](IMPLEMENTATION_ROADMAP.md) · [Backend gaps](BACKEND_GAP_MATRIX.md)

## GitHub

| ID | Theo dõi | Trạng thái |
| --- | --- | --- |
| F01 | [Admin #60](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/60) | Tái sử dụng tracking |
| F02–03 | [Admin #92](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/92), [#93](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/93) | Foundation và visual QA |
| F04–06 | [Admin #94](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/94), [#95](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/95), [#96](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/96) | Chờ các wave tương ứng |
| F07–12 | [Backend #168](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/168), [#169](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/169), [#170](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/170), [#171](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/171), [#172](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/172), [#173](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/173) | Chờ quyết định nghiệp vụ Wave 7 |

Đã thiết lập 11 quan hệ blocked_by qua GitHub API. Tiêu chí, mức ưu tiên, liên kết kiểm thử và điều kiện triển khai nằm trong từng issue. GitHub Projects từ chối truy cập qua integration với lỗi Resource not accessible by integration. Trạng thái được theo dõi trên issue và PR.
