# LOCEN Studio Indigo · Yêu cầu thiết kế Google Stitch

Thiết kế lại Admin Ecommerce bán lẻ thời trang trên snapshot Admin dev `c332fea9b6ad202cffe2e1d85b9060fe99f4c435`, Backend dev `47c54558cf9e2016f9613aab4038fff004b0ab00`. Hướng Indigo và font **Be Vietnam Pro** là cơ sở. Dùng bảng dưới để dựng tất cả frame Existing và nối luồng. Dùng Screen ID để lấy từng field, danh sách cột, action, trạng thái, source và API từ audit khi làm từng nhóm. [Audit chi tiết](ADMIN_UI_FEATURE_INVENTORY.md#muc-6) · [Đính chính sau đối chiếu](ADMIN_UI_FEATURE_INVENTORY.md#muc-21) · [Đề xuất Phase 3](ADMIN_UI_ENHANCEMENT_PROPOSAL.md)

## 1. Phạm vi thiết kế và quy tắc giao Stitch

- Dùng **EXISTING** cho chức năng hiện tại, **BACKEND_READY** cho năng lực Backend chưa được Admin Web tích hợp, **UI_ENHANCEMENT** cho cải tiến dùng API hiện tại, **BACKEND_REQUIRED** cho phần phải bổ sung API/nghiệp vụ và **FUTURE_SCOPE** cho phạm vi dài hạn. Duyệt thiết kế là trục riêng. Ghi phân loại ở tên frame/handoff, không thêm badge kỹ thuật vào UI vận hành.
- Dựng theo batch. Với từng Screen ID, đưa cho Stitch yêu cầu ở đây và đặc tả tương ứng trong audit. Với API và quyền, dùng phần đối chiếu ở audit mục 8–9 và 21. Các prototype trước đó chỉ minh họa giao diện, không làm nguồn cho quyền, trạng thái hay hợp đồng.
- Giữ 60 frame route, 4 alias, 1 fallback, 10 tab và 69 ngữ cảnh overlay/xác nhận trong danh mục audit. Ngoài số đếm trên còn có biến thể state, role và viewport. Với create/edit dùng chung component, giữ hành vi riêng và hai frame khi route tách.
- Trang chi tiết **Đơn hàng** và **Sản phẩm** có route riêng, giữ nút quay lại, breadcrumb, trạng thái URL và ID. Trong các module còn lại, giữ route detail thật và drawer/modal chỉ cho hành động phụ, xem thêm, lọc hoặc xác nhận khi source có.
- Bố cục ưu tiên tác nghiệp. Tránh hero, lead card và biểu đồ chưa có dữ liệu. Bảng hiển thị theo tập dữ liệu backend cho phép, không suy ra tiền, tồn, thuế, tổng đơn hoặc trạng thái chỉ từ hàng đang render. Dùng dữ liệu ví dụ giả lập và nhãn số liệu rõ nghĩa.

## 2. Sitemap và điều hướng

```mermaid
flowchart TD
  Shell["LOCEN Studio Admin"] --> Login["Đăng nhập, hết phiên, 403 và 404"]
  Shell --> Dash["Tổng quan /"]
  Shell --> Catalog["Catalog: sản phẩm, thuộc tính, nhãn, bảng size, danh mục, thương hiệu"]
  Shell --> Sales["Bán hàng: đơn, thanh toán, vận đơn, hóa đơn"]
  Shell --> Stock["Vận hành: tồn kho, giữ hàng, kho"]
  Shell --> Marketing["Marketing: khuyến mãi và voucher"]
  Shell --> Customer["Khách hàng và đánh giá"]
  Shell --> Connect["Tích hợp và cấu hình vận chuyển"]
  Shell --> Admin["Quản trị: VAT, nhân viên, nhật ký"]
  Catalog --> Product["Chi tiết sản phẩm, create/edit, biến thể"]
  Sales --> Order["Chi tiết đơn, đổi trả, thao tác vận hành"]
  Sales --> Pay["Thanh toán chi tiết và tích hợp provider"]
  Sales --> Shipment["Tạo và chi tiết vận đơn"]
  Sales --> Invoice["Hóa đơn vận hành và tài liệu thuế"]
  Stock --> Scope["Tab tồn/biến động và giữ hàng theo kho"]
  Marketing --> Usage["Tạo/sửa, rule và lượt dùng voucher"]
  Customer --> Profile["Chi tiết khách, phân khúc và membership"]
  Admin --> Staff["Hồ sơ, quyền và lịch sử nhân viên"]
```

Sidebar ở vai trò vận hành theo nhóm trên. Dashboard riêng. Default menu theo visibility trong source. Với mục 403 hoặc khác biệt giữa menu và quyền API, kiểm quyền hiệu lực trước khi thiết kế menu theo capability. Các route đi qua nút/breadcrumb/tab được ghi ở phần 3 và vẫn có đường truy cập. Khi collapse giữ tên truy cập và tooltip, trên mobile dùng drawer. Giữ search/filter qua URL ở những màn source sử dụng query. Giữ các alias sau.

| Route alias | Đích existing |
| --- | --- |
| /carriers | /integrations/shipping-providers |
| /carriers/:providerId | /integrations/shipping-providers/:providerId |
| /inventory/warehouses | /warehouses |
| /payments/integrations | /integrations/payment-providers |
| * | /404 |

## 3. Danh mục frame route

Tất cả hàng trong bảng này mang phân loại **EXISTING**. Tên frame Stitch dùng IND-EX-{Screen ID}, ví dụ IND-EX-ORD-003. Cột **Nội dung phải giữ** tóm lược phần bắt buộc. Cột **Screen** dẫn tới từng field/action/overlay chi tiết. Các route path được giữ theo Router, gồm tham số động. Trạng thái permission, loading/error, disabled, validation và responsive áp dụng thêm các mục 5–7.

| Screen ID | Module | Route | Vai trò ở route | Nội dung phải giữ |
| --- | --- | --- | --- | --- |
| [AUTH-001](ADMIN_UI_FEATURE_INVENTORY.md#auth-001) · Đăng nhập | Xác thực | `/login` | Công khai | Email, mật khẩu, hiện/ẩn mật khẩu, redirect theo guard, thông báo xác thực và pending. |
| [APP-001](ADMIN_UI_FEATURE_INVENTORY.md#app-001) · Từ chối truy cập | Hệ thống | `/403` | Công khai | Thông báo thiếu quyền và đường quay lại hợp lệ. Giữ phân biệt thiếu quyền với 404 hoặc phiên hết. |
| [APP-002](ADMIN_UI_FEATURE_INVENTORY.md#app-002) · Không tìm thấy | Hệ thống | `/404` | Công khai | Thông báo không tìm thấy, fallback wildcard và hành động quay lại. |
| [DASH-001](ADMIN_UI_FEATURE_INVENTORY.md#dash-001) · Dashboard | Dashboard | `/` | Phiên đã xác thực | KPI đơn, khoản payment, pending, reviews, tồn thấp và đang giao; đơn gần đây, đánh giá chờ và hàng tồn; giữ thứ tự xử lý và ghi đúng mẫu số theo GAP-010–012. |
| [PROD-001](ADMIN_UI_FEATURE_INVENTORY.md#prod-001) · Danh sách sản phẩm | Sản phẩm | `/products` | Phiên đã xác thực | Thumbnail, trạng thái bản ghi và sản phẩm tách riêng; tìm kiếm/filter, sort/paging, quick edit, bulk trạng thái/xóa và reindex theo quyền. |
| [PROD-002](ADMIN_UI_FEATURE_INVENTORY.md#prod-002) · Tạo sản phẩm | Sản phẩm | `/products/new` | Phiên đã xác thực | Tên, slug, thương hiệu, danh mục, mô tả ngắn/dài, vòng đời, featured, media và lỗi tạo. Chính sách returnPolicy ở DTO Backend chưa có control catalog Existing. |
| [PROD-003](ADMIN_UI_FEATURE_INVENTORY.md#prod-003) · Chi tiết sản phẩm | Sản phẩm | `/products/:id` | Phiên đã xác thực | Ảnh chính, brand/danh mục, trạng thái, khoảng giá, biến thể, mức sẵn sàng và tồn kho; liên kết sửa, variants và tồn. |
| [PROD-004](ADMIN_UI_FEATURE_INVENTORY.md#prod-004) · Sửa sản phẩm | Sản phẩm | `/products/:id/edit` | Phiên đã xác thực | Giữ schema cùng trường tạo, prefill, cảnh báo chưa lưu, media add/reorder/đặt chính/xóa, biến thể liên quan, lỗi field/phiên bản. |
| [PROD-005](ADMIN_UI_FEATURE_INVENTORY.md#prod-005) · Biến thể | Sản phẩm | `/products/:id/variants` | Phiên đã xác thực | SKU, barcode và tên biến thể, attribute values, giá gốc/giá bán/giá so sánh, trọng lượng, ảnh, status và soft delete; tạo/sửa/xóa theo quyền. |
| [CAT-001](ADMIN_UI_FEATURE_INVENTORY.md#cat-001) · Danh mục | Danh mục | `/categories` | Phiên đã xác thực | Tìm danh mục, tên, trạng thái, thứ tự, ngày tạo; điều hướng tạo/sửa, thao tác dòng theo quyền. |
| [CAT-002](ADMIN_UI_FEATURE_INVENTORY.md#cat-002) · Tạo danh mục | Danh mục | `/categories/new` | Phiên đã xác thực | Tên, slug, danh mục cha, thứ tự, trạng thái, mô tả và field chính sách có ở form. |
| [CAT-003](ADMIN_UI_FEATURE_INVENTORY.md#cat-003) · Sửa danh mục | Danh mục | `/categories/:id/edit` | Phiên đã xác thực | Giữ dữ liệu đã tải ít nhất gồm tên/slug/cha/thứ tự/status/mô tả, điều kiện phân cấp và modal xác nhận. |
| [BRAND-001](ADMIN_UI_FEATURE_INVENTORY.md#brand-001) · Thương hiệu | Thương hiệu | `/brands` | Phiên đã xác thực | Danh sách, tìm kiếm và row actions; drawer/modal tạo/sửa với tên, slug, mô tả, trạng thái; xóa theo quyền. |
| [CARR-001](ADMIN_UI_FEATURE_INVENTORY.md#carr-001) · Nhà vận chuyển | Nhà vận chuyển | `/integrations/shipping-providers` | Phiên đã xác thực | Danh sách provider, trạng thái cấu hình và credential đã lưu, connection/last check, thêm/chỉnh theo capability. |
| [CARR-002](ADMIN_UI_FEATURE_INVENTORY.md#carr-002) · Chi tiết nhà vận chuyển | Nhà vận chuyển | `/integrations/shipping-providers/:providerId` | Phiên đã xác thực | Các trường provider/config, masked API key/secret/webhook secret, kho lấy hàng, service code và test connection/webhook nếu được cấp. |
| [INV-001](ADMIN_UI_FEATURE_INVENTORY.md#inv-001) · Danh sách kho | Kho và tồn kho | `/warehouses` | Phiên đã xác thực | Tên/mã/vị trí/status/ngày tạo. Create/edit kho và thao tác theo role, giữ entry dẫn Reservation/Stock. |
| [INV-002](ADMIN_UI_FEATURE_INVENTORY.md#inv-002) · Tạo kho | Kho và tồn kho | `/warehouses/new` | ADMIN, SUPER_ADMIN | Tên/mã, địa chỉ đường/địa giới, status, thông tin điểm lấy hàng, liên hệ, kho tham chiếu đang hoạt động. |
| [INV-003](ADMIN_UI_FEATURE_INVENTORY.md#inv-003) · Sửa kho | Kho và tồn kho | `/warehouses/:id/edit` | ADMIN, SUPER_ADMIN | Prefill kho, địa chỉ và pickup; giữ validation và hành vi khi kho inactive. |
| [INV-004](ADMIN_UI_FEATURE_INVENTORY.md#inv-004) · Reservation | Kho và tồn kho | `/inventory/reservations` | Phiên đã xác thực | Capability GLOBAL hoặc danh sách kho được gán; lọc order/variant/kho/status; lượng giữ, expiry, ngày tạo, paging. |
| [INV-005](ADMIN_UI_FEATURE_INVENTORY.md#inv-005) · Tồn kho | Kho và tồn kho | `/inventory/stock` | Phiên đã xác thực | Tab Tồn kho/Lịch sử biến động, tìm SKU/sản phẩm, warehouse, vật lý/giữ/khả dụng; adjustment, import/export/count và preview theo capability. |
| [TAX-001](ADMIN_UI_FEATURE_INVENTORY.md#tax-001) · Cấu hình VAT | VAT | `/tax-configuration` | ADMIN, SUPER_ADMIN | Cấu hình category thuế, treatment, active, assignment, khoảng thời gian và rule nguồn; xử lý xung đột khi lưu. |
| [ORD-001](ADMIN_UI_FEATURE_INVENTORY.md#ord-001) · Hàng đợi đổi trả | Đơn hàng và đổi trả | `/orders/returns` | ADMIN, SUPER_ADMIN | Queue theo trạng thái/đơn, return detail, verify/approve/reject, nhận/kiểm, đổi/hoàn, evidence, timeline và điều kiện maker/checker. |
| [ORD-002](ADMIN_UI_FEATURE_INVENTORY.md#ord-002) · Danh sách đơn | Đơn hàng và đổi trả | `/orders` | Phiên đã xác thực | Keyword, customerId context, createdFrom/To, trạng thái đơn/thanh toán/vận đơn/method, sort/paging; attention, snapshot khách, tiền và link đổi trả theo quyền. |
| [ORD-003](ADMIN_UI_FEATURE_INVENTORY.md#ord-003) · Chi tiết đơn | Đơn hàng và đổi trả | `/orders/:id` | Phiên đã xác thực | Trang riêng. Mã/copy, timeline, attention, snapshot khách/địa chỉ, dòng sản phẩm, note, voucher/tiền/ship/VAT, action bar, payment/shipment/invoice/returns và cancellation operation. |
| [PAY-001](ADMIN_UI_FEATURE_INVENTORY.md#pay-001) · Danh sách thanh toán | Thanh toán | `/payments` | Phiên đã xác thực | Mã đơn, phương thức, trạng thái, tổng tiền, lúc thu, lúc tạo, lọc ngày tạo và sort/paging; link detail. |
| [PAY-002](ADMIN_UI_FEATURE_INVENTORY.md#pay-002) · Nhà cung cấp thanh toán | Thanh toán | `/integrations/payment-providers` | Phiên đã xác thực | Danh sách MoMo/PayPal, trạng thái readiness/configuration và quyền truy cập config. |
| [PAY-003](ADMIN_UI_FEATURE_INVENTORY.md#pay-003) · Cấu hình nhà cung cấp thanh toán | Thanh toán | `/integrations/payment-providers/:providerCode` | Phiên đã xác thực | Mỗi provider có form credential mask, environment, endpoint/callback, timeout/currency riêng, validation và kết quả test cấu hình theo source. |
| [PAY-004](ADMIN_UI_FEATURE_INVENTORY.md#pay-004) · Chi tiết thanh toán | Thanh toán | `/payments/:id` | Phiên đã xác thực | Payment record, order link, trạng thái, phương thức, số tiền, mốc thời gian/transactions, thu COD qua confirm khi eligible. Lịch sử refund/webhook riêng mới là đề xuất. |
| [SHIP-001](ADMIN_UI_FEATURE_INVENTORY.md#ship-001) · Danh sách vận đơn | Vận đơn | `/shipments` | Phiên đã xác thực | Mã/tracking, đơn vị vận chuyển, người nhận, trạng thái, phí/dự kiến giao và cập nhật; filter/sort/paging, create/detail. |
| [SHIP-002](ADMIN_UI_FEATURE_INVENTORY.md#ship-002) · Tạo vận đơn | Vận đơn | `/shipments/new` | Phiên đã xác thực | Order ID, carrier mode theo snapshot/configured/manual, provider/tracking/lịch giao/cước, lý do override khi có và ghi chú. |
| [SHIP-003](ADMIN_UI_FEATURE_INVENTORY.md#ship-003) · Chi tiết vận đơn | Vận đơn | `/shipments/:id` | Phiên đã xác thực | Chi tiết vận đơn, local/provider status, tracking, ETA và phí; edit/transition/sync/reconcile/cancel theo mode và quyền; event timeline. |
| [INVCE-001](ADMIN_UI_FEATURE_INVENTORY.md#invce-001) · Danh sách hóa đơn | Hóa đơn | `/invoices` | Phiên đã xác thực | Mã hóa đơn, mã đơn, khách, trạng thái hóa đơn/thanh toán, tổng, ngày phát hành/tạo; tìm và paging. |
| [INVCE-002](ADMIN_UI_FEATURE_INVENTORY.md#invce-002) · Chi tiết hóa đơn | Hóa đơn | `/invoices/:id` | Phiên đã xác thực | Hóa đơn vận hành và giá trị nguồn, void có lý do, file download. Khối chứng từ thuế/CSV/external record có entitlement riêng. |
| [BADGE-001](ADMIN_UI_FEATURE_INVENTORY.md#badge-001) · Danh sách nhãn | Nhãn sản phẩm | `/product-badges` | ADMIN, SUPER_ADMIN | Danh sách nhãn; trạng thái, hiển thị theo scope, điều hướng tạo/sửa và action được nguồn hỗ trợ. |
| [BADGE-002](ADMIN_UI_FEATURE_INVENTORY.md#badge-002) · Tạo nhãn | Nhãn sản phẩm | `/product-badges/new` | ADMIN, SUPER_ADMIN | Tạo nhãn và dữ liệu gán target hiện có với trường/validation của form. |
| [BADGE-003](ADMIN_UI_FEATURE_INVENTORY.md#badge-003) · Sửa nhãn | Nhãn sản phẩm | `/product-badges/:id/edit` | ADMIN, SUPER_ADMIN | Sửa nhãn, gán/gỡ sản phẩm và điều kiện áp dụng từ source. |
| [SIZE-001](ADMIN_UI_FEATURE_INVENTORY.md#size-001) · Danh sách bảng size | Bảng size | `/size-guides` | ADMIN, SUPER_ADMIN | Tìm bảng size, trạng thái, phạm vi gán, ưu tiên và lối vào create/edit. |
| [SIZE-002](ADMIN_UI_FEATURE_INVENTORY.md#size-002) · Tạo bảng size | Bảng size | `/size-guides/new` | ADMIN, SUPER_ADMIN | Tên, measurement, ảnh, ghi chú, bảng dòng/cột kích cỡ, active, phạm vi gán theo product/category/brand và ưu tiên. |
| [SIZE-003](ADMIN_UI_FEATURE_INVENTORY.md#size-003) · Sửa bảng size | Bảng size | `/size-guides/:id/edit` | ADMIN, SUPER_ADMIN | Prefill, chỉnh hàng/cột và unit, assignment/ưu tiên, sao chép khi có source, lỗi phạm vi và validate kích thước. |
| [ATTR-001](ADMIN_UI_FEATURE_INVENTORY.md#attr-001) · Danh sách thuộc tính | Thuộc tính | `/product-attributes` | ADMIN, SUPER_ADMIN | Thuộc tính và mã/loại, trạng thái bản ghi, số values và cập nhật; tìm/sort/paging/các thao tác đúng source. |
| [ATTR-002](ADMIN_UI_FEATURE_INVENTORY.md#attr-002) · Tạo thuộc tính | Thuộc tính | `/product-attributes/new` | ADMIN, SUPER_ADMIN | Tên, mã, loại thuộc tính, validation và điều kiện thêm values. |
| [ATTR-003](ADMIN_UI_FEATURE_INVENTORY.md#attr-003) · Sửa thuộc tính | Thuộc tính | `/product-attributes/:id/edit` | ADMIN, SUPER_ADMIN | Sửa definition, giá trị và điều kiện khi mã/loại bị ràng buộc; giữ định danh tồn tại. |
| [ETA-001](ADMIN_UI_FEATURE_INVENTORY.md#eta-001) · Tuyến dự kiến giao hàng | Tuyến dự kiến | `/delivery-rules` | ADMIN, SUPER_ADMIN | Danh sách tuyến, carrier, dịch vụ, kho, tỉnh/xã, lịch, min/max ngày, ưu tiên, hiệu lực, coverage, active/guaranteed; xem thử và lịch sử. |
| [CAL-001](ADMIN_UI_FEATURE_INVENTORY.md#cal-001) · Lịch vận hành | Lịch vận hành | `/shipping-calendars` | ADMIN, SUPER_ADMIN | Danh sách lịch theo mục đích, workdays, giờ mở/cutoff/đóng, ngày nghỉ, active, preview theo ngày và trạng thái conflict. |
| [FREE-001](ADMIN_UI_FEATURE_INVENTORY.md#free-001) · Miễn phí vận chuyển | Miễn phí vận chuyển | `/free-shipping` | ADMIN, SUPER_ADMIN | Toggle áp dụng toàn shop, ngưỡng tiền hàng sau giảm giá, revision, lưu lỗi conflict và tải cấu hình mới. |
| [POL-001](ADMIN_UI_FEATURE_INVENTORY.md#pol-001) · Chính sách vận chuyển | Chính sách vận chuyển | `/shipping-policy` | ADMIN, SUPER_ADMIN | Danh sách version/draft/published/archive, tiêu đề/nội dung/hiệu lực, capability edit/publish/archive và history. |
| [PROMO-001](ADMIN_UI_FEATURE_INVENTORY.md#promo-001) · Danh sách khuyến mãi | Khuyến mãi | `/promotions` | ADMIN, SUPER_ADMIN | Tên, search/status, kiểu/giá trị giảm, hiệu lực, record status, usage và row actions. |
| [PROMO-002](ADMIN_UI_FEATURE_INVENTORY.md#promo-002) · Tạo khuyến mãi | Khuyến mãi | `/promotions/new` | ADMIN, SUPER_ADMIN | Tên/mô tả, kiểu giảm/giới hạn, đơn tối thiểu, scope, rule, start/end, usage, active. Lỗi giá trị và điều kiện. |
| [PROMO-003](ADMIN_UI_FEATURE_INVENTORY.md#promo-003) · Sửa khuyến mãi | Khuyến mãi | `/promotions/:id` | ADMIN, SUPER_ADMIN | Prefill và sửa promotion, edit rule và xóa theo điều kiện, hiển thị conflict hoặc validation. |
| [VOU-001](ADMIN_UI_FEATURE_INVENTORY.md#vou-001) · Danh sách voucher | Voucher | `/vouchers` | Phiên đã xác thực | Mã, promotion, giảm, record status, usage, hiệu lực, trạng thái, CRUD theo quyền và link lượt dùng. |
| [VOU-002](ADMIN_UI_FEATURE_INVENTORY.md#vou-002) · Lượt sử dụng voucher | Voucher | `/vouchers/:id/usages` | Phiên đã xác thực | Route lịch sử usage, mã đơn/khách, usedAt, số tiền giảm và paging. |
| [VOU-003](ADMIN_UI_FEATURE_INVENTORY.md#vou-003) · Tạo voucher | Voucher | `/vouchers/new` | ADMIN, SUPER_ADMIN | Mã, liên kết promotion, total/per-user cap, start/end, active và lỗi trùng/điều kiện. |
| [VOU-004](ADMIN_UI_FEATURE_INVENTORY.md#vou-004) · Sửa voucher | Voucher | `/vouchers/:id` | ADMIN, SUPER_ADMIN | Prefill voucher, phạm vi ngày và limit, cập nhật theo quyền, liên kết lịch sử sử dụng. |
| [REV-001](ADMIN_UI_FEATURE_INVENTORY.md#rev-001) · Kiểm duyệt đánh giá | Đánh giá | `/reviews` | Phiên đã xác thực | Review, sản phẩm, sao, status, ngày gửi, filter, drawer ảnh/nội dung, approve/reject reason và bulk pending nếu source cho phép. |
| [CUS-001](ADMIN_UI_FEATURE_INVENTORY.md#cus-001) · Danh sách khách hàng | Khách hàng | `/customers` | STAFF, ADMIN, SUPER_ADMIN | Tên/email/phone/status/gender/điểm/ngày tạo; tìm email/phone, filter, create/edit theo quyền. Giữ row link profile. |
| [CUS-002](ADMIN_UI_FEATURE_INVENTORY.md#cus-002) · Phân khúc khách hàng | Khách hàng | `/customers/segments` | STAFF, ADMIN, SUPER_ADMIN | Segment, khoảng mua gần nhất, đơn thành công/net collected, kỳ báo cáo và cohort, offer program/receipt, trạng thái observation/reconciliation. |
| [CUS-003](ADMIN_UI_FEATURE_INVENTORY.md#cus-003) · Chi tiết khách hàng | Khách hàng | `/customers/:customerId` | STAFF, ADMIN, SUPER_ADMIN | Profile/address/orders/purchase summary/membership; hiển thị ledger, lý do, document ref, điều chỉnh/approval theo quyền và provenance. |
| [USER-001](ADMIN_UI_FEATURE_INVENTORY.md#user-001) · Danh sách nhân viên | Nhân viên | `/users` | ADMIN, SUPER_ADMIN | Danh sách nhân viên, role/status, tìm liên hệ, thêm/sửa/khóa hoặc xóa mềm theo khả năng quản trị người đích. |
| [USER-002](ADMIN_UI_FEATURE_INVENTORY.md#user-002) · Chi tiết nhân viên | Nhân viên | `/users/:id` | ADMIN, SUPER_ADMIN | Profile, Roles and permissions, History. Preview sửa GLOBAL override/role tài khoản, lý do, version và lịch sử. Gán/gỡ kho thuộc WH-101/102 đã duyệt thiết kế; sửa mapping permission của role vẫn là đề xuất riêng. Chưa có caller Admin Web Existing cho hai nhóm API. |
| [AUD-001](ADMIN_UI_FEATURE_INVENTORY.md#aud-001) · Nhật ký audit | Nhật ký | `/audit-log` | ADMIN, SUPER_ADMIN | Dòng nhật ký read-only: thời điểm, actor, action, target và chi tiết; filter theo contract và trước/sau khi backend trả. |

## 4. Tab và overlay

| Trang cha | Tab phải giữ | Behavior |
| --- | --- | --- |
| INV-005 Tồn kho | Tồn kho, lịch sử biến động | State cục bộ. Cột và bộ lọc đúng tab. History giữ variant, kho, loại, số lượng và trước/sau theo DTO. |
| CUS-003 Chi tiết khách | Profile, Addresses, Orders, Purchase summary, Membership | Query tab, có default Profile, giữ context quay lại danh sách hoặc phân khúc. Quyền chỉnh hồ sơ và ledger khác nhau. |
| USER-002 Chi tiết nhân viên | Profile, Roles and permissions, History | Query tab, mặc định Profile. Giữ context quay về danh sách nhân viên, scope GLOBAL/kho và lịch sử đọc theo quyền. |

Tất cả tab và overlay dưới đây thuộc **EXISTING**. Dùng tên frame IND-EX-{TAB/OVL-ID} và giữ điều kiện từ frame cha. Các overlay kế thừa route, quyền và dữ liệu của frame cha. Mỗi nhóm cần ít nhất default, pending, validation/failure và kết quả được trả từ hệ thống. Confirm hủy/xóa/duyệt phải ghi hành động và đối tượng. Filter drawer giữ nhập, xóa từng mục, reset và áp dụng; không để drawer bị dùng làm màn chi tiết đơn/sản phẩm.

| Frame phụ | Màn hình cha | Route kế thừa | Ngữ cảnh và yêu cầu |
| --- | --- | --- | --- |
| [OVL-001](ADMIN_UI_FEATURE_INVENTORY.md#ovl-001) | PROD-001 | `/products` | Drawer/Modal · ProductFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-002](ADMIN_UI_FEATURE_INVENTORY.md#ovl-002) | PROD-001 | `/products` | Drawer/Modal · status === 'ARCHIVED'. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-003](ADMIN_UI_FEATURE_INVENTORY.md#ovl-003) | PROD-001 | `/products` | Drawer/Modal · Xác nhận theo điều kiện của action trong audit. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-004](ADMIN_UI_FEATURE_INVENTORY.md#ovl-004) | PROD-001 | `/products` | Drawer/Modal · Rebuild product search index?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-005](ADMIN_UI_FEATURE_INVENTORY.md#ovl-005) | PROD-001 | `/products` | Drawer/Modal · Delete product?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-006](ADMIN_UI_FEATURE_INVENTORY.md#ovl-006) | PROD-002 | `/products/new` | Drawer/Modal · Discard unsaved changes?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-007](ADMIN_UI_FEATURE_INVENTORY.md#ovl-007) | PROD-002 | `/products/new` | Drawer/Modal · Remove media?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-008](ADMIN_UI_FEATURE_INVENTORY.md#ovl-008) | PROD-004 | `/products/:id/edit` | Drawer/Modal · Discard unsaved changes?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-009](ADMIN_UI_FEATURE_INVENTORY.md#ovl-009) | PROD-004 | `/products/:id/edit` | Drawer/Modal · Remove media?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-010](ADMIN_UI_FEATURE_INVENTORY.md#ovl-010) | PROD-005 | `/products/:id/variants` | Drawer/Modal · Xác nhận theo điều kiện của action trong audit. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-011](ADMIN_UI_FEATURE_INVENTORY.md#ovl-011) | PROD-005 | `/products/:id/variants` | Drawer/Modal · Delete variant?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-012](ADMIN_UI_FEATURE_INVENTORY.md#ovl-012) | CAT-001 | `/categories` | Drawer/Modal · Delete category?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-013](ADMIN_UI_FEATURE_INVENTORY.md#ovl-013) | CAT-002 | `/categories/new` | Drawer/Modal · Discard unsaved changes?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-014](ADMIN_UI_FEATURE_INVENTORY.md#ovl-014) | CAT-003 | `/categories/:id/edit` | Drawer/Modal · Discard unsaved changes?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-015](ADMIN_UI_FEATURE_INVENTORY.md#ovl-015) | BRAND-001 | `/brands` | Drawer/Modal · Xác nhận theo điều kiện của action trong audit. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-016](ADMIN_UI_FEATURE_INVENTORY.md#ovl-016) | BRAND-001 | `/brands` | Drawer/Modal · Delete brand?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-017](ADMIN_UI_FEATURE_INVENTORY.md#ovl-017) | CARR-001 | `/integrations/shipping-providers` | Drawer/Modal · CarrierFormModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-018](ADMIN_UI_FEATURE_INVENTORY.md#ovl-018) | CARR-001 | `/integrations/shipping-providers` | Drawer/Modal · Xác nhận theo điều kiện của action trong audit. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-019](ADMIN_UI_FEATURE_INVENTORY.md#ovl-019) | CARR-002 | `/integrations/shipping-providers/:providerId` | Drawer/Modal · AhamoveIntegrationDrawer. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-020](ADMIN_UI_FEATURE_INVENTORY.md#ovl-020) | CARR-002 | `/integrations/shipping-providers/:providerId` | Drawer/Modal · CarrierConfigModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-021](ADMIN_UI_FEATURE_INVENTORY.md#ovl-021) | INV-001 | `/warehouses` | Drawer/Modal · Delete warehouse?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [TAB-001](ADMIN_UI_FEATURE_INVENTORY.md#tab-001) | INV-005 | `/inventory/stock` | Tab · Tồn kho. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [TAB-002](ADMIN_UI_FEATURE_INVENTORY.md#tab-002) | INV-005 | `/inventory/stock` | Tab · Lịch sử biến động. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [OVL-022](ADMIN_UI_FEATURE_INVENTORY.md#ovl-022) | INV-005 | `/inventory/stock` | Drawer/Modal · InventoryExportModal. Giữ trạng thái file/job, validation, kết quả và retry phù hợp. |
| [OVL-023](ADMIN_UI_FEATURE_INVENTORY.md#ovl-023) | INV-005 | `/inventory/stock` | Drawer/Modal · InventoryCountModal. Giữ trạng thái file/job, validation, kết quả và retry phù hợp. |
| [OVL-024](ADMIN_UI_FEATURE_INVENTORY.md#ovl-024) | INV-005 | `/inventory/stock` | Drawer/Modal · InventoryFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-025](ADMIN_UI_FEATURE_INVENTORY.md#ovl-025) | INV-005 | `/inventory/stock` | Drawer/Modal · ImportStockModal. Giữ trạng thái file/job, validation, kết quả và retry phù hợp. |
| [OVL-026](ADMIN_UI_FEATURE_INVENTORY.md#ovl-026) | INV-005 | `/inventory/stock` | Drawer/Modal · AdjustStockModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-027](ADMIN_UI_FEATURE_INVENTORY.md#ovl-027) | ORD-001 | `/orders/returns` | Drawer/Modal · Cancel exchange?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-028](ADMIN_UI_FEATURE_INVENTORY.md#ovl-028) | ORD-001 | `/orders/returns` | Drawer/Modal · Confirm the COD refund transfer?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-029](ADMIN_UI_FEATURE_INVENTORY.md#ovl-029) | ORD-002 | `/orders` | Drawer/Modal · OrderFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-030](ADMIN_UI_FEATURE_INVENTORY.md#ovl-030) | ORD-003 | `/orders/:id` | Drawer/Modal · CancelOrderModal. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-031](ADMIN_UI_FEATURE_INVENTORY.md#ovl-031) | ORD-003 | `/orders/:id` | Drawer/Modal · actionDef.confirmTitle. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-032](ADMIN_UI_FEATURE_INVENTORY.md#ovl-032) | ORD-003 | `/orders/:id` | Drawer/Modal · Xác nhận theo điều kiện của action trong audit. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-033](ADMIN_UI_FEATURE_INVENTORY.md#ovl-033) | ORD-003 | `/orders/:id` | Drawer/Modal · Cancel exchange?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-034](ADMIN_UI_FEATURE_INVENTORY.md#ovl-034) | ORD-003 | `/orders/:id` | Drawer/Modal · Confirm the COD refund transfer?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-035](ADMIN_UI_FEATURE_INVENTORY.md#ovl-035) | PAY-001 | `/payments` | Drawer/Modal · PaymentFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-036](ADMIN_UI_FEATURE_INVENTORY.md#ovl-036) | PAY-004 | `/payments/:id` | Drawer/Modal · Mark payment as paid?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-037](ADMIN_UI_FEATURE_INVENTORY.md#ovl-037) | SHIP-001 | `/shipments` | Drawer/Modal · ShipmentFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-038](ADMIN_UI_FEATURE_INVENTORY.md#ovl-038) | SHIP-003 | `/shipments/:id` | Drawer/Modal · ShipmentEditModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-039](ADMIN_UI_FEATURE_INVENTORY.md#ovl-039) | SHIP-003 | `/shipments/:id` | Drawer/Modal · ShipmentStatusUpdateModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-040](ADMIN_UI_FEATURE_INVENTORY.md#ovl-040) | SHIP-003 | `/shipments/:id` | Drawer/Modal · CancelShipmentProviderModal. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-041](ADMIN_UI_FEATURE_INVENTORY.md#ovl-041) | INVCE-001 | `/invoices` | Drawer/Modal · InvoiceFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-042](ADMIN_UI_FEATURE_INVENTORY.md#ovl-042) | INVCE-002 | `/invoices/:id` | Drawer/Modal · VoidInvoiceModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-043](ADMIN_UI_FEATURE_INVENTORY.md#ovl-043) | ATTR-001 | `/product-attributes` | Drawer/Modal · Delete product attribute?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-044](ADMIN_UI_FEATURE_INVENTORY.md#ovl-044) | ATTR-002 | `/product-attributes/new` | Drawer/Modal · Discard unsaved changes?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-045](ADMIN_UI_FEATURE_INVENTORY.md#ovl-045) | ATTR-003 | `/product-attributes/:id/edit` | Drawer/Modal · Discard unsaved changes?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-046](ADMIN_UI_FEATURE_INVENTORY.md#ovl-046) | PROMO-001 | `/promotions` | Drawer/Modal · PromotionFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-047](ADMIN_UI_FEATURE_INVENTORY.md#ovl-047) | PROMO-001 | `/promotions` | Drawer/Modal · Delete promotion?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-048](ADMIN_UI_FEATURE_INVENTORY.md#ovl-048) | PROMO-002 | `/promotions/new` | Drawer/Modal · RuleFormModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-049](ADMIN_UI_FEATURE_INVENTORY.md#ovl-049) | PROMO-002 | `/promotions/new` | Drawer/Modal · Remove rule?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-050](ADMIN_UI_FEATURE_INVENTORY.md#ovl-050) | PROMO-003 | `/promotions/:id` | Drawer/Modal · RuleFormModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-051](ADMIN_UI_FEATURE_INVENTORY.md#ovl-051) | PROMO-003 | `/promotions/:id` | Drawer/Modal · Remove rule?. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-052](ADMIN_UI_FEATURE_INVENTORY.md#ovl-052) | VOU-001 | `/vouchers` | Drawer/Modal · VoucherFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-053](ADMIN_UI_FEATURE_INVENTORY.md#ovl-053) | VOU-001 | `/vouchers` | Drawer/Modal · Delete voucher?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [OVL-054](ADMIN_UI_FEATURE_INVENTORY.md#ovl-054) | REV-001 | `/reviews` | Drawer/Modal · ReviewDrawer. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-055](ADMIN_UI_FEATURE_INVENTORY.md#ovl-055) | CUS-001 | `/customers` | Drawer/Modal · CustomerFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-056](ADMIN_UI_FEATURE_INVENTORY.md#ovl-056) | CUS-001 | `/customers` | Drawer/Modal · CustomerFormModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-057](ADMIN_UI_FEATURE_INVENTORY.md#ovl-057) | CUS-001 | `/customers` | Drawer/Modal · Xác nhận theo điều kiện của action trong audit. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-058](ADMIN_UI_FEATURE_INVENTORY.md#ovl-058) | CUS-001 | `/customers` | Drawer/Modal · Soft delete customer?. Giữ confirm, đối tượng, lý do nếu có, xử lý pending và lỗi. |
| [TAB-003](ADMIN_UI_FEATURE_INVENTORY.md#tab-003) | CUS-003 | `/customers/:customerId` | Tab · Hồ sơ. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [TAB-004](ADMIN_UI_FEATURE_INVENTORY.md#tab-004) | CUS-003 | `/customers/:customerId` | Tab · Địa chỉ. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [TAB-005](ADMIN_UI_FEATURE_INVENTORY.md#tab-005) | CUS-003 | `/customers/:customerId` | Tab · Đơn hàng. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [TAB-006](ADMIN_UI_FEATURE_INVENTORY.md#tab-006) | CUS-003 | `/customers/:customerId` | Tab · Tổng quan. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [TAB-007](ADMIN_UI_FEATURE_INVENTORY.md#tab-007) | CUS-003 | `/customers/:customerId` | Tab · Membership. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [OVL-059](ADMIN_UI_FEATURE_INVENTORY.md#ovl-059) | CUS-003 | `/customers/:customerId` | Drawer/Modal · CustomerFormModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-060](ADMIN_UI_FEATURE_INVENTORY.md#ovl-060) | CUS-003 | `/customers/:customerId` | Drawer/Modal · AdjustmentDialog. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-061](ADMIN_UI_FEATURE_INVENTORY.md#ovl-061) | CUS-003 | `/customers/:customerId` | Drawer/Modal · Xác nhận theo điều kiện của action trong audit. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-062](ADMIN_UI_FEATURE_INVENTORY.md#ovl-062) | CUS-003 | `/customers/:customerId` | Drawer/Modal · Redemption details. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-063](ADMIN_UI_FEATURE_INVENTORY.md#ovl-063) | USER-001 | `/users` | Drawer/Modal · UserFiltersDrawer. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |
| [OVL-064](ADMIN_UI_FEATURE_INVENTORY.md#ovl-064) | USER-001 | `/users` | Drawer/Modal · UserFormModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-065](ADMIN_UI_FEATURE_INVENTORY.md#ovl-065) | USER-001 | `/users` | Hộp thoại thao tác tài khoản nhân viên · UserAccountActionDialog. Từ menu thao tác dòng: khi canManage, hiển thị Khóa nếu trạng thái ACTIVE, Mở khóa nếu LOCKED; không hiển thị hai thao tác này ở trạng thái khác hoặc khi thiếu quyền. Xóa mềm luôn hiển thị nhưng chỉ bật khi canManage, không kiểm tra thêm trạng thái tài khoản ở UI. canManage yêu cầu phiên có người dùng, không tự thao tác tài khoản của mình, và role SUPER_ADMIN hoặc ADMIN với mọi role của tài khoản đích thuộc STAFF/CUSTOMER; Backend vẫn quyết định quyền thực thi. Hiển thị đối tượng (email nhân viên), tác động, lý do bắt buộc (1–500 ký tự sau trim), Hủy/xác nhận, trạng thái đang xử lý chống gửi lặp, lỗi trường/lỗi chung và thông báo kết quả. |
| [TAB-008](ADMIN_UI_FEATURE_INVENTORY.md#tab-008) | USER-002 | `/users/:id` | Tab · Hồ sơ. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [TAB-009](ADMIN_UI_FEATURE_INVENTORY.md#tab-009) | USER-002 | `/users/:id` | Tab · Phân quyền. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [TAB-010](ADMIN_UI_FEATURE_INVENTORY.md#tab-010) | USER-002 | `/users/:id` | Tab · Lịch sử. Giữ thứ tự tab, field/quyền và trạng thái query con. |
| [OVL-066](ADMIN_UI_FEATURE_INVENTORY.md#ovl-066) | USER-002 | `/users/:id` | Hộp thoại thao tác tài khoản nhân viên · UserAccountActionDialog. Từ header trang chi tiết: khóa hoặc mở khóa theo quyền và trạng thái tài khoản; không có thao tác xóa mềm tại đây. Hiển thị đối tượng (email nhân viên), tác động, lý do bắt buộc (1–500 ký tự sau trim), Hủy/xác nhận, trạng thái đang xử lý chống gửi lặp, lỗi trường/lỗi chung và thông báo kết quả. |
| [OVL-067](ADMIN_UI_FEATURE_INVENTORY.md#ovl-067) | USER-002 | `/users/:id` | Drawer/Modal · UserFormModal. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-068](ADMIN_UI_FEATURE_INVENTORY.md#ovl-068) | USER-002 | `/users/:id` | Drawer/Modal · StaffPermissionChangeDialog. Đối chiếu field, điều kiện hiển thị và action qua Screen ID trước khi render. |
| [OVL-069](ADMIN_UI_FEATURE_INVENTORY.md#ovl-069) | AUD-001 | `/audit-log` | Drawer/Modal · Filter Audit Log. Giữ trường lọc, chips, áp dụng/reset và trạng thái rỗng/lỗi. |

## 5. Điều kiện action và trạng thái có ý nghĩa nghiệp vụ

| Nhóm | Hiển thị, disable và xác nhận | Tình huống cần một biến thể riêng |
| --- | --- | --- |
| Auth | Login, refresh và logout theo contract. Không đưa nút đăng ký Admin hay form reset password nếu chưa có route được xác minh. | Bootstrap, hết phiên, sai credentials, thiếu quyền, route 404, quay lại đích hợp lệ. |
| Catalog | Đọc theo product.read, ghi theo quyền module, reindex riêng; điều kiện phiên bản nếu quick edit sử dụng precondition. Bulk UI phản hồi từng item theo cách hiện có. | DRAFT/PUBLISHED/ARCHIVED, soft delete tách riêng, thiếu ảnh chính hoặc SKU; upload đang kiểm, file bị từ chối, error preview. Giữ condition của return policy nếu field có trong form nguồn. |
| Order và Shipment | Đọc/ghi/cancel/reconcile là permission khác nhau. Confirm PENDING chỉ ở COD theo backend. Khi xử lý online kiểm payment/hold; điều kiện giao và complete bám state machine. Hủy cần lý do và status; provider chưa xác nhận giữ trạng thái operation. | Late payment/REFUND_REQUIRED, hold thiếu, order invalid, provider pending/UNKNOWN/REJECTED/CONFIRMED, booking/event ngoài thứ tự, kép lỗi tích hợp và conflict. |
| Payment | Ghi thu COD bằng order ID, confirmation và trạng thái đúng, in-flight disable. Dùng refresh lịch sử giao dịch đã có. | Payment record PENDING/INITIATED/PAID/FAILED/PARTIALLY_REFUNDED/REFUNDED/CANCELLED; Payment Status trên order có NOT_REQUIRED. Lọc ngày Created At, không gán nghĩa Paid At. |
| Return/Refund | Từng action theo transition verify/approve/reject/receive/inspect/refund/exchange. Chờ receipt/inspection hợp lệ. COD maker/checker khác nhau; reference, tiền, status và permission đúng. PayPal verification cần provider/chứng từ có căn cứ. | Trạng thái đổi trả/đổi biến thể/hoàn tiền tách riêng, timeout và stale record. Không thể chuyển từ ONLINE trực tiếp sang CTA PayPal nếu capability chưa xác minh. |
| Inventory | Reservation read tập global/kho được gán qua capability. Stock write hiện dùng guard ADMIN/SUPER_ADMIN và backend inventory.write. Export và count/import có capability riêng. | Kho không truy cập, 0 khả dụng, phần giữ lớn hơn thay đổi dự kiến, signed ADJUST, outcome row-level, count preview/commit token stale, XLSX malformed/empty. |
| Invoice/VAT | Invoice issue/void và tax document dùng quyền khác nhau. Void reason và confirm, giữ snapshot VAT. | Hóa đơn nội bộ issued/paid/voided/refunded; chứng từ thuế chưa chuẩn bị, có CSV hoặc external record. Không suy ra hóa đơn điện tử đã phát hành từ invoice ISSUED. |
| Marketing/CRM | Sửa rule/offer/voucher theo phạm vi/sku/quota và hiệu lực. Quyền hồ sơ, điểm, duyệt membership tách riêng. | Quá giới hạn sử dụng, chưa tới ngày, hết hạn. Segment chưa đủ dữ liệu, đang quan sát/đối soát, không có khách phù hợp, member ledger cũ không có tham chiếu. |
| Review | Hiện action theo review status hiện tại và quyền; lý do khi từ chối. | Chờ duyệt, đã duyệt, bị từ chối, lỗi ảnh hoặc stale review. |
| Integrations | Provider enabled, sandbox/production, timeout, kết nối và credential đã lưu. Dùng input mask và flag thay thế, không điền lại secret đầy đủ. | Chưa cấu hình, credential đã lưu, không đọc được trạng thái kết nối, lỗi test, callback chưa xác minh. Draft/publish/archive, hiệu lực và revision của settings tách rõ. |
| Staff/Audit | Staff permission theo minimum role, target, delegation, assignment, version và reason; save có preview nếu source hỗ trợ. Audit chỉ đọc. | GLOBAL, WAREHOUSE, account inactive, eligible nhưng không cấp, override DENY/ALLOW, read-only; audit detail 403 không lọt metadata ngoài quyền. |

Mọi danh sách cần xét **loading skeleton**, dữ liệu rỗng, tìm kiếm không kết quả, lỗi mạng/API có retry và 403. Form cần default, focus, dirty, validation tại field, submitting với một request, success dựa response, lỗi có thể thử lại và conflict dẫn tới tải bản mới. Với timeout cần trạng thái “đang xác minh kết quả” khi Backend có operation/idempotency. Phân biệt 401 hết phiên, 403 thiếu quyền và 404 thiếu đối tượng. Giữ các lý do và cảnh báo theo contract, không đưa CTA mở quyền hoặc bypass flow trong 403.

## 6. Design system Indigo và responsive

| Token / component | Yêu cầu Stitch |
| --- | --- |
| Màu | Canvas `#F5F6FA`, surface `#FFFFFF`, chữ `#1D2433`, chữ phụ `#535E73`, border `#E3E7EF`, primary `#4F46C8`, nền chọn `#EFEEFF`. Dark Indigo dùng canvas `#141925`, surface `#1C2432`, chữ `#EEF1F9`, chữ phụ `#B7C2D4`, accent `#A39CF2`. |
| Chữ và spacing | Be Vietnam Pro cho toàn bộ UI, số tiền VND locale vi-VN, tabular numerals cho bảng tiền/thời gian, page title 24–30 px, body 14 px, bảng 13–14 px, border nhẹ, spacing 4/8/12/16/24/32/48, radius control 7–8 px/card 10–12 px. |
| Bảng và toolbar | Cơ sở gồm tiêu đề, count theo server, search/debounce, sort control với chiều, chips, row actions, pagination gốc 0 ở API và hiển thị theo người dùng. Header sticky nếu thực sự hữu ích. Bulk bar theo quyền và điều kiện chọn. |
| Form | Label, helper, required, khối field phụ thuộc và lỗi sát field. Dùng CTA rõ ràng, calendar/range, picker, input currency, toggle, file preview, progress và cancel phù hợp contract. |
| Status, timeline, overlay | Lucide icon cạnh nhãn; semantic success/warning/error/info/neutral có chữ; stepper chỉ dùng cho vòng đời xác định. Overlay quản lý focus, Escape và trả focus, hit target ≥44 px trên mobile. |
| Accessibility | Tương phản AA, focus rõ, labels tên có thể đọc bằng assistive technology, keyboard navigation, tránh hover-only. Dùng nội dung trạng thái chữ, reduced motion và báo lỗi động đúng ngữ cảnh. |
| 1440/1280 | Sidebar khoảng 230 px (có collapse), topbar/breadcrumb, bảng có đủ field. Tách cột chi tiết order/product thành vùng nội dung và ngữ cảnh khi đủ rộng. |
| 1024/768 | Sidebar rail hoặc menu thu gọn. Bảng vẫn truy cập đủ cột bằng cuộn nội vùng. Giữ bộ lọc, chi tiết lỗi và nút action có quyền. |
| 390 | Menu drawer, card và bố cục 1 cột, bảng cuộn ngang trong container, không cuộn ngang toàn trang. Dialog cao vừa, action có mục tiêu chạm; giữ link tới trang chi tiết. |

## 7. Phạm vi và trạng thái duyệt

| Phạm vi | Phân loại | Quyết định |
| --- | --- | --- |
| Dashboard tiền thu/hoàn/ròng và drill-down | BACKEND_REQUIRED | DEC-01 đã duyệt thiết kế báo cáo bằng dữ liệu thực. Chưa có API tổng hợp đã xác minh. |
| Menu/route/action theo quyền hiệu lực | UI_ENHANCEMENT | DEC-02 đã duyệt. Giữ chính sách quyền hiện hành và xử lý 403 trực tiếp. |
| Đọc lịch sử refunds/webhook; workflow refund ngoài đổi trả | BACKEND_READY cho panel đọc, BACKEND_REQUIRED cho workflow mới | DEC-03 đã duyệt thiết kế đầy đủ, giữ tách biệt đổi trả. |
| Hàng đợi ngoại lệ vận đơn, phân công và SLA | BACKEND_REQUIRED | DEC-04 đã duyệt thiết kế. SLA cụ thể và trigger cần chốt thêm. |
| Pilot Loyalty catalog, redemptions, bàn giao và ledger | BACKEND_READY hoặc EXISTING theo frame; BACKEND_REQUIRED cho assignee/ghi trạng thái chuẩn bị và báo cáo mới | DEC-05 đã duyệt thiết kế theo hợp đồng hiện có, không tạo ledger thứ hai. |
| Phân công kho, PDF đổi trả và return policy catalog | BACKEND_READY trong hợp đồng có sẵn, BACKEND_REQUIRED nếu thêm raw/reset chưa có | Đã duyệt thiết kế. Không mở grant mới hoặc thêm chứng từ refund vào Return. |
| Offer issuance, chuyển kho, bulk variants, broadcast, global search, lợi nhuận | FUTURE_SCOPE hoặc BACKEND_REQUIRED tùy đề xuất, chưa duyệt | Giữ tách khỏi batch mở rộng đã duyệt. |

## 8. Checklist nghiệm thu gói thiết kế

1. Đối chiếu từng route và Screen ID với ma trận audit; giữ 4 alias và fallback, 10 tab cùng 69 ngữ cảnh overlay.
2. Với từng module kiểm list/detail/create/edit thực có, bộ lọc, cột và cả số trang, kết quả filter reset và URL back/forward nếu source hỗ trợ.
3. Kiểm mọi CTA nghiệp vụ theo trạng thái, vai trò hiệu lực, scope và đối tượng. Kiểm confirmation, lỗi, pending và state after mutation. Luồng CTA chỉ có trong đề xuất không bước vào Existing.
4. Dùng ít nhất fixture COD, online PayPal và online chưa xác định provider, hủy pending/unknown, staff ngoài kho và XLSX xung đột. Kiểm tiếp user/site data thật chỉ ngoài phạm vi tài liệu khi được duyệt.
5. Đính bản đã xác nhận DEC-01–05 cùng frame mục 10. Rà trạng thái capability/API chưa có và scope trước khi bàn giao. Trong batch Existing giữ hành vi đã thấy và ghi chú các U của audit khi một trường hoặc ngữ cảnh chưa được xác minh.

## 9. Bộ fixture nghiệm thu cho thiết kế

Các case trong bảng là phiếu rà soát thiết kế. Kết quả thực thi đã chạy được ghi riêng trong audit mục 21.5.

| Case | Dữ liệu và quyền mẫu | Kết quả frame phải thể hiện |
| --- | --- | --- |
| QA-01 · Phiên | ADMIN bấm deep link, cookie refresh thất bại; một phiên khác là STAFF thiếu quyền | Login nhận route đích hợp lệ khi hết phiên. STAFF thấy 403 với nội dung và hướng quay lại so với 404 cho bản ghi thiếu. |
| QA-02 · Product/Catalog | Sản phẩm DRAFT thiếu ảnh chính và chỉ một SKU hoạt động; chỉnh rank hoặc giá khi người khác đã lưu | CTA theo quyền, field không hợp lệ sát control; số SKU hoạt động và trạng thái ảnh rõ. Khi nguồn hỗ trợ version conflict, tải lại bản mới trước khi tiếp tục. |
| QA-03 · Order List | Mở danh sách từ khách hàng, nhập keyword và ngày, thay sort rồi trở về từ chi tiết | customerId context, giá trị filter, thanh toán, vận đơn, số trang và attention được đọc đúng. Chip reset và back không làm mất ngữ cảnh hỗ trợ bằng URL. |
| QA-04 · COD | Đơn COD PENDING có đủ hold. Nhân viên bấm hai lần vào nút xác nhận | Confirm dialog hợp lệ, button chỉ gửi một lần. Sau response mới cập nhật state. Nút Thu COD ở Payment vẫn có trạng thái và kiểm quyền riêng. |
| QA-05 · Hủy carrier | Hãng timeout trước khi xác nhận, operation UNKNOWN; sau đó có bằng chứng hủy | Card đối soát chờ xác nhận, không gắn CANCELLED cho đơn. Chỉ khi response CONFIRMED mới hiển thị tiến trình đã chốt. Trường hợp REJECTED có giải thích rõ. |
| QA-06 · Return/Refund | Hồ sơ đã inspect, refund COD có maker cùng phiên; giả lập checker khác và bản ghi ONLINE nhưng không có capture PayPal | UI disable/ẩn hành động tự duyệt; checker đủ quyền xem chứng cứ và xác nhận. ONLINE chưa có proof PayPal không được biểu diễn như CTA chắc chắn khả dụng. |
| QA-07 · Tồn kho | STAFF có assignment kho A thử đọc kho B. ADMIN nhập XLSX hợp lệ lúc preview nhưng tồn bị sửa trước commit | Thể hiện tập kho được phép và 403 theo capability. Preview/commit thấy conflict ở từng job/dòng phù hợp; không báo thành công khi còn lỗi. |
| QA-08 · VAT và invoice | Invoice PAID có snapshot nhưng tài khoản thiếu quyền tax hoặc chỉ có quyền đọc | Hiện trạng thái invoice và snapshot đúng quyền. Chặn prep/export/void theo quyền và điều kiện. Phân biệt chứng từ xuất ngoài hệ thống. |
| QA-09 · Loyalty/CRM | Hồ sơ có ledger cũ thiếu documentRef và report cohort đang quan sát; refund muộn ảnh hưởng net collected | Thể hiện null bằng trạng thái thiếu dữ liệu/đang xử lý. Không điền chứng từ suy ra. Bảng paging đúng kỳ/from-to; form approval chỉ cho người đủ quyền. |
| QA-10 · Marketing và review | Voucher hết hạn hoặc hết lượt; review đang PENDING đã được người khác xử lý | Status/kỳ hiệu lực rõ, ngăn action khi điều kiện không còn đúng, giữ option tải lại dữ liệu hiện hành và chỉ báo lỗi hợp đồng. |
| QA-11 · Integration | Provider chưa có credential, kết nối lỗi; Shipping policy draft bị thay phiên bản | Nhãn readiness phù hợp. Field secret mặc định masked/không được điền lại. Không báo kết nối OK nếu provider không xác nhận. Conflict giữ nội dung cần xem lại. |
| QA-12 · Quản trị | ADMIN sửa quyền vượt delegation hoặc role target không hợp lệ; Staff bị thu hồi kho giữa phiên | Permission preview lý do/phiên bản, kết quả 403/stale theo backend, dữ liệu không có quyền được gỡ khỏi UI. Actor và trước/sau chỉ hiện trong audit khi được phép. |
| QA-13 · Responsive | Mở ORD-003, PROD-005, INV-005 và USER-002 ở 1440/1280/1024/768/390 | Không cắt mất action được phép. Bảng cuộn trong vùng chứa, ngày/tiền đọc được, drawer hỗ trợ Escape/tab order và focus quay về nút mở. |

Khi tạo batch Stitch, đặt tên frame bằng Screen ID, tên màn hình, role/scope và trạng thái. Gói review gồm frame success và footer/overlay state cần so cùng nhau. Chỉ giao developer khi mapping được đóng cho các action có rủi ro cao và các khác biệt được duyệt theo hồ sơ DEC.


<a id="frame-da-duyet"></a>

## 10. Frame mở rộng đã duyệt thiết kế

Các ID dưới đây là **tên frame Stitch**. Chỉ dùng route thật cho điểm vào Existing. Route mới, menu vận hành và API chưa có chốt riêng khi triển khai. Giữ Indigo, Be Vietnam Pro, dữ liệu mẫu và chuẩn responsive mục 6. Việc duyệt frame không cấp quyền người dùng, không sửa SLA và không làm cho endpoint đề xuất trở thành endpoint khả dụng. [Quyết định DEC-01–05](ADMIN_UI_ENHANCEMENT_PROPOSAL.md#quyet-dinh)

```mermaid
flowchart TD
  D["DASH-001 · Tổng quan"] --> FIN["FIN-101 · Tài chính theo kỳ"] --> DRILL["FIN-102 · Giao dịch theo chỉ số"]
  NAV["Shell: role, permission, kho"] --> CAP["ACC-101 · Điều hướng theo quyền"]
  CAP --> DENIED["ACC-102 · 403 trực tiếp"]
  PAY["PAY-004 / ORD-003"] --> RX["REF-101 · Tra và kiểm hạn mức"] --> RR["REF-102/103 · Gửi và duyệt"]
  RR --> RE["REF-104/105 · Thực hiện, đối soát"]
  SHIP["SHIP-001/003 · Vận đơn"] --> EQ["EXC-101 · Hàng đợi ngoại lệ"] --> ED["EXC-102/103 · Xử lý và lịch sử"]
  ED --> SLA["EXC-104 · Cấu hình SLA"]
  CUS["CUS-003 · Membership"] --> LP["LOY-101/102 · Chương trình và quà"]
  LP --> LQ["LOY-103/104 · Lượt đổi và bàn giao"]
  LQ --> LL["LOY-105/106 · Ledger và đối soát"]
  USER["USER-002 · Chi tiết nhân viên"] --> WH["WH-101/102 · Phân công kho"]
  RET["ORD-001/003 · Đổi trả"] --> PDF["PDF-101/102/103 · Chứng từ PDF"]
  PROD["PROD-003/004 và CAT-003"] --> POLICY["RET-P101/102/103 · Chính sách đổi trả"]
```

| Frame ID | Phân loại | Điểm mở và chức năng | Action, trạng thái, quyền và giới hạn |
| --- | --- | --- | --- |
| FIN-101 | BACKEND_REQUIRED | DASH-001 → Dashboard tài chính. Từ/đến ngày VN, phương thức, tổng tiền thu thành công, tổng hoàn thành công, thu ròng, giá trị đơn hàng, giá trị đơn hàng chưa thanh toán, COD chờ thu và COD chờ đối soát. Series thu/hoàn/ròng, breakdown theo method và mốc dữ liệu. | Quyền báo cáo tài chính/scope cần Backend chốt. Nhấp tile hoặc điểm chart đi FIN-102 cùng query. Loading, rỗng, lỗi, thiếu capability, dữ liệu chưa hoàn chỉnh. Không dùng số 0 thay dữ liệu chưa có. |
| FIN-102 | BACKEND_REQUIRED | Drill-down theo metric từ FIN-101. Cột đơn, giao dịch gốc/khoản hoàn, phương thức, amount, trạng thái, confirmed/settled time, liên kết chi tiết. Bảng server paged và totals theo contract. | Giữ metricKey, timezone, kỳ, method, scope để kết quả drill-down cùng mẫu số. Hỗ trợ back về tổng quan. Không tải đủ các trang để tính tổng. 403, kết quả trống hoặc snapshot quá cũ. |
| ACC-101 | UI_ENHANCEMENT | Shell, Sidebar, Menu, Guard, nút/row actions. Dùng permissions/me và reservation scope ở phần đã hỗ trợ. Kiểm entitlement riêng theo module con, thao tác và đối tượng. | Bootstrap/capability đang tải, thao tác hợp quyền, thiếu action trong trang đọc được, cấp quyền phiên thay đổi, GLOBAL/WAREHOUSE, và link cũ. Backend revalidate. Không thêm grant Catalog hay đổi quyền Voucher STAFF. |
| ACC-102 | UI_ENHANCEMENT | Route URL trực tiếp thiếu quyền dùng 403/Access Denied, breadcrumb và hướng quay lại. | Tách 403, 404, hết phiên và lỗi mạng; không render dữ liệu tạm trước khi capability hợp lệ. Dữ liệu protected theo Backend. |
| REF-100 | BACKEND_READY | PAY-004 → panel đọc refunds/webhook kết nối audit vận hành. | Dùng quyền payment.read khi endpoint cho phép. Trường audit/redacted an toàn, timing/status riêng. GET/refetch lỗi cục bộ; không expose body thô nhạy cảm. |
| REF-101 | BACKEND_REQUIRED | Tra đơn, payment và giao dịch gốc. Cho chọn lý do tình huống trùng, thanh toán muộn, hủy hợp lệ đơn trả trước, sai sót nghiệp vụ. Xem số đã thu, đã hoàn, đang giữ và tối đa còn hoàn. | STAFF đọc theo quyền và phạm vi; ADMIN hiện Tạo yêu cầu khi đủ data. Nhánh COD chưa thu điều hướng về hủy khoản phải thu hiện hành; số chưa thu không mở refund. Hạn mức lấy server, stale/404/403. |
| REF-102 | BACKEND_REQUIRED | Form toàn phần/một phần, amount, reason và chứng từ nếu yêu cầu. Review giao dịch gốc, currency, provider, phần còn có thể hoàn. | ADMIN được đề nghị trong workflow đề xuất. Server kiểm amount, eligibility, doc, scope và đồng thời. Confirm, submitting, validation, duplicate/idempotency, conflict/refetch. |
| REF-103 | BACKEND_REQUIRED | Queue/chi tiết chờ duyệt, soát request/evidence, timeline actor, duyệt hoặc từ chối có lý do. | SUPER_ADMIN hoặc permission phê duyệt tương ứng. Maker không thể tự duyệt, kể cả có cùng role. Thiếu quyền đọc tài liệu, chưa xác minh chứng từ, stale amount và lock sau gửi có state riêng. |
| REF-104 | BACKEND_REQUIRED | Thực hiện sau duyệt. Nhánh API tự động theo capability provider đã kiểm chứng hoặc thủ công có chứng từ. Giữ trạng thái đang xử lý, thành công, thất bại và kết quả chưa xác định. | Quyền execution/settlement phải chốt. Không xác nhận thành công theo thao tác nhấn. Idempotency và revalidation trước khi ghi, query lại thay vì lặp lệnh khi timeout. |
| REF-105 | BACKEND_REQUIRED | Đối soát và lịch sử ngoài đổi trả. Audit người tạo, người duyệt, thực thi, tham chiếu, số tiền và timestamp, link giao dịch nguồn. | COD đã thu hoàn thủ công có chứng từ/xác nhận đối soát. Tách hủy phải thu. Refund liên kết transaction gốc và lượng giữ; không dùng để bỏ qua Return policy. |
| EXC-101 | BACKEND_REQUIRED | Queue ngoại lệ vận đơn. Loại ngoại lệ, Order/Shipment ID, carrier, kho, priority, assignee, xuất hiện lúc nào, hạn và trạng thái. Filter kho, assignee, loại, priority, trạng thái, hạn; server paging. | Chỉ hàng thuộc quyền hiệu lực. Giữ trường hợp chưa có shipmentId khi booking fail. Loading/rỗng/lỗi/403/stale; không tự gán hạn SLA. |
| EXC-102 | BACKEND_REQUIRED | Detail ngoại lệ, trạng thái operation gốc, phí/COD nếu có bằng chứng, link Order/Shipment, ghi chú và lịch sử. | Đọc đúng scope, biết provider đang chờ/unknown/rejected/confirmed. EXC state độc lập với Order/Payment/Shipment. Action nghiệp vụ mở flow gốc và đi qua gate gốc. |
| EXC-103 | BACKEND_REQUIRED | Phân công, cập nhật tiến độ xử lý, ghi chú/đóng tác vụ kèm nguồn chứng cứ; hiển thị version và lịch sử actor. | Role cập nhật/đóng và ai phụ trách còn cần chốt. Fire duplicate guard, conflict/refetch, missing owner và thiếu scope. Không đổi trạng thái ba resource gốc khi đóng tác vụ. |
| EXC-104 | BACKEND_REQUIRED | Khung cấu hình SLA theo loại, priority, kho/provider nếu chính sách được duyệt. | Default chưa phê duyệt, hiện “Chưa cấu hình” thay số giờ/ngày. Version, preview ảnh hưởng, audit, không đặt SLA cứng. |
| LOY-101 | BACKEND_READY | Danh mục chương trình, create/edit/publish/unpublish. Name ≤150, description ≤1.000, startsAt/endsAt, provinceCodes, version và published. | Chỉ vai trò được phép theo hợp đồng pilot. Kỳ hiệu lực [startsAt, endsAt), công bố tách hiệu lực. Conflict version và field validation, giữ lệnh với Idempotency-Key. |
| LOY-102 | BACKEND_READY | Danh mục quà, create/edit và trạng thái công bố. Program, name, description, imageUrl, points nguyên dương, availableStock không âm, customerLimit và version. | Quản trị catalog/tồn/publish theo quyền. Phân biệt tồn khả dụng nhập bởi Admin và suất đã giữ. Giữ upload nếu provider contract có, nếu không thì field imageUrl đang có. Sửa giá/cấu hình không hồi tố lượt đã chấp nhận. |
| LOY-103 | BACKEND_READY | Queue/lượt đổi. ID lượt, khách, quà, điểm snapshot, acceptedAt/targetAt/receivedAt, status, reviewRequired và event; lọc customerId, status, reviewRequired, page/size theo API; thông tin ngày dùng để hiển thị, filter khác cần contract. | Read dành cho nhân sự được cấu hình đúng nhóm pilot. Assignee và filter assignee thuộc LOY-107. Không suy diễn cá nhân phụ trách từ actor gần nhất trong audit. |
| LOY-104 | BACKEND_READY | Detail và hành động bàn giao. Xem ACCEPTED đã tiếp nhận và đang chờ chuẩn bị, bắt đầu bàn giao, nhận bằng chứng khách nhận, hủy, shop unable, refund/replacement/confirm restock theo state machine. | ACCEPTED đã do backend ghi; không tạo command “nhận” mới. Bằng chứng documentRef, reason, receivedAt nếu yêu cầu, restockConfirmed. Cảnh báo HANDOVER_PENDING/chờ xác minh, 7 ngày theo nguồn; không tự hoàn do hết hạn target. |
| LOY-105 | EXISTING | Điểm vào CUS-003 tab Membership. Lịch sử tích/dùng/adjust/refund có nguồn ledger, giữ filter/time/page hiện hành và cho mở redemption detail tương ứng khi ID có. | Hiện số dư hiện có, hàng cũ có thể null, approval giữ quy định maker/checker. Không tạo ledger tách rời. |
| LOY-106 | BACKEND_READY | Đối soát chi tiết một lượt theo events và ledger, snapshot giá/điểm, trước/sau, evidence, hạn xử lý và trạng thái restock. | Địa chỉ, người nhận và thông tin liên hệ chỉ khi backend trả cho actor được cấp. Không cộng hoàn live từ dữ liệu một trang, không tự điều chỉnh qualifying points. |
| LOY-107 | BACKEND_REQUIRED | Thành phần assignee/chuẩn bị riêng được lưu trữ và thống kê đổi thưởng toàn kỳ theo xác nhận. | Actor audit là lịch sử. Nếu chỉ hiển thị checklist chuẩn bị cục bộ, không gửi trạng thái mới. Định nghĩa owner, metric và reporting contract trước khi gắn số liệu thực. |
| WH-101 | BACKEND_READY | USER-002 → khu vực Phân công kho. Đọc kind, warehouseIds và version của user mục tiêu. Hiện kho active, tên/mã từ dữ liệu được cấp và phân biệt STAFF_ACCESS với ADMIN_DELEGATION. | Quyền warehouse.assignments.manage, ADMIN/SUPER_ADMIN, account active, đúng đối tượng. ADMIN xem phần nằm trong delegation của mình, không tự cấp cho chính mình. Loading, không có kho, 403 và conflict rõ ràng. |
| WH-102 | BACKEND_READY | Drawer chọn một warehouse và xác nhận gán/gỡ, reason, version; tóm tắt phạm vi trước/sau và liên kết lịch sử nhân viên. | PUT {warehouseId} với assigned, version, reason. Kho phải active và trong delegation của actor nếu ADMIN. Chặn ghi khi version stale, tải lại; gỡ cập nhật scope nhưng không biến thành grant Global. |
| PDF-101 | BACKEND_READY | ORD-001 và ORD-003 → chi tiết return → danh sách chứng từ theo page/size. Hiện loại nguồn khách/nội bộ, tên tệp, mốc và trạng thái từ response, tải có ticket. | return.read và scope return. Tải lại lấy ticket mới khi hết hạn; giao file bằng cùng identity, không dùng URL công khai. Read-only với return đã đóng. |
| PDF-102 | BACKEND_READY | Drawer upload PDF tối đa 20 MiB, begin/upload parts/complete, tiến độ, abort, PENDING_SCAN, AVAILABLE rồi attach vào return mục tiêu. | return.write trên return active. Chỉ attach asset sạch, QUARANTINED và sai file/error không attach. Giữ lọc scope, asset ID và lỗi checksum/scan, retry không tự coi tệp đã gắn. |
| PDF-103 | BACKEND_READY | Drawer thay thế/thu hồi chứng từ và xác nhận tệp đích. Giữ lịch sử và trạng thái hết hạn. | PUT assetId với replaces nếu được phép, DELETE thu hồi theo quyền. Return đóng khóa ghi, policy 90 ngày sau đóng từ backend. Không tái sử dụng API này cho refund ngoài đổi trả. |
| RET-P101 | BACKEND_READY | CAT-002/003 và PROD-002/004 → khối chính sách đổi trả. Category có raw returnPolicy; product create/update khai báo optional. Hiện 4 giá trị với giải nghĩa theo nguồn. | Category/Product write và DTO tương ứng; thay đổi có hiệu lực với checkout tương lai. Update bỏ trống không xóa giá trị cũ theo service. Khi đang sửa product mà không có raw policy, không prefill từ policy effective. |
| RET-P102 | BACKEND_READY | PROD-003 Order-aware preview và ORD-003/return detail nếu item có snapshot: policy effective của catalog và policy tại thời điểm mua hiển thị riêng. | Resolve lấy mức chặt nhất từ product và danh mục chưa xóa; thiếu cấu hình fallback REVIEW_REQUIRED. Giữ snapshot sau khi catalog thay đổi, không sửa điều kiện trả hàng ngoài luồng. |
| RET-P103 | BACKEND_REQUIRED | Khung chỉnh sửa raw policy của product khi response đọc Admin trả effective; phương án reset/kế thừa cần contract rõ. | Tách raw/effective/source và state thiếu dữ liệu. Disable reset/edit không rõ parity, tránh gửi resolved vào cấu hình riêng và thay nghĩa null. |

### 10.1. Điều hướng và dữ liệu cho frame ưu tiên

- **Dashboard** dùng ngày xác nhận của thu/hoàn ở VN. Date range phải đi cùng bảng giao dịch. Tile tổng order value và chưa trả có mô tả tập đơn đủ điều kiện theo định nghĩa sau chốt backend. Tách COD chờ thu, COD chờ đối soát và COD đã thu. Dùng dữ liệu ví dụ 10.000.000 ₫ thu, 1.500.000 ₫ hoàn, thu ròng 8.500.000 ₫, bao gồm khoản hoàn thuộc đơn cũ. [DEC-01](ADMIN_UI_ENHANCEMENT_PROPOSAL.md#quyet-dinh-da-xac-nhan)
- **Ngoại lệ** có đủ tám nhóm được duyệt. Lỗi tạo vận đơn và hủy chờ phản hồi carrier có thể tham chiếu booking/cancellation operation. Giao thất bại và hàng hoàn tham chiếu ShipmentStatus. Giao quá dự kiến, không đồng bộ, lệch phí và lệch/chưa đối soát COD cần công thức phát sinh và dữ liệu so sánh được xác nhận. Mức ưu tiên và SLA không hard-code. [DEC-04](ADMIN_UI_ENHANCEMENT_PROPOSAL.md#quyet-dinh-da-xac-nhan)
- **Loyalty** dùng enum ACCEPTED, HANDOVER_PENDING, FULFILLED, CLAIM_REQUESTED, REPLACEMENT_PENDING, CANCELLED, REFUNDED. Các command tham chiếu BEGIN_HANDOVER, FULFILL, CANCEL, SHOP_UNABLE, REFUND, EXCEPTIONAL_REFUND, REPLACE, FULFILL_REPLACEMENT, REJECT_CLAIM, REPLACEMENT_UNABLE, CONFIRM_RESTOCK theo capability và điều kiện Backend, không suy ra tất cả available cho mỗi status. Giữ chứng từ, reason, version, idempotency, ledger và restock boundary. Đối chiếu pilot CSKH/kho/Admin/Super Admin theo tài liệu, không đúc thêm workflow. [Backend #117](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/117) · [Design #130](https://github.com/NguyenVanLoc2002/ecommerce-backend/pull/130) · [Backend #132](https://github.com/NguyenVanLoc2002/ecommerce-backend/issues/132) · [Admin #81](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/81)
- **PDF và phân công kho** áp loading/error 403/404/stale ở ngữ cảnh panel, giữ trạng thái trang cha. Kho gỡ khỏi tập active khi deactivate từ nguồn. CTA chỉnh scope không xuất hiện khi actor không quản người đích. PDF hiển thị tệp đang quét riêng với tệp hợp lệ; link tải private có expiry và yêu cầu đúng phiên. [Audit GAP-018–019](ADMIN_UI_FEATURE_INVENTORY.md#muc-21)
- **Return policy catalog** giữ đúng STANDARD, SEALED_ONLY, REVIEW_REQUIRED, CUSTOMIZED_FINAL_SALE, với thứ tự độ chặt từ Backend. STANDARD cho discretionary return; SEALED_ONLY yêu cầu unopened. Khi thiếu cấu hình thì REVIEW_REQUIRED. Đọc theo effective trên product, raw trên category và snapshot trên đơn theo khả năng payload. [Audit GAP-021](ADMIN_UI_FEATURE_INVENTORY.md#muc-21)

### 10.2. Hợp đồng và điểm cần chốt trước khi triển khai

| Nhóm frame | API hiện hữu hoặc phụ thuộc | Quy tắc Stitch cần ghi trong annotation |
| --- | --- | --- |
| ACC | GET /api/v1/admin/permissions/me và GET /api/v1/admin/permissions/me/reservation-warehouses | Mô hình capability là quyết định cho từng tài khoản và scope. Chỉ dùng để render hoặc chặn route trên UI; kiểm quyền lại khi truy vấn hoặc gửi lệnh. Trả về 403 khi truy cập trực tiếp trái quyền. |
| REF | GET /admin/payments/{id}/refunds và /webhook-logs, POST /admin/payments/{id}/refund và POST /admin/payments/refunds/{refundCode}/complete đã có | Panel đọc dùng permission theo từng API. Không ánh xạ thẳng nút “Phê duyệt yêu cầu” vào completeRefund hiện có. Maker/checker, bằng chứng ngoài Return và hạn mức cạnh tranh chung là hợp đồng phải duyệt riêng. |
| LOY | GET/POST /admin/loyalty/programs, /rewards; PUT theo ID và publication. GET /redemptions và detail; POST /redemptions/{id}/actions. Đường dẫn dưới /api/v1 | Publication gửi published và version. List redemption dùng customerId/status/reviewRequired/page/size. Command dùng Idempotency-Key, action/reason/documentRef, receivedAt nếu action yêu cầu và restockConfirmed theo rule. Reason ≤500, documentRef ≤100 theo DTO. Xử lý conflict, lỗi domain và replay theo OpenAPI pilot. |
| WH | GET /api/v1/admin/users/{userId}/warehouse-assignments; PUT cùng gốc /{warehouseId} | View trả kind, warehouseIds, version. Lệnh có reason bắt buộc, version ≤45 ký tự, assigned boolean. Danh sách kho ứng viên không cấp ngầm; nếu nguồn chỉ trả kho đang gán, cần xác minh cách lấy ứng viên đúng delegation. Khi thiếu nguồn ứng viên giữ state không thể chọn. |
| PDF | GET/POST/PUT/DELETE trong /api/v1/admin/orders/{orderId}/returns/{returnId}/documents | begin/sign/complete/poll trước attach. Ticket từ POST /{assetId}/download hết hạn sau 60 giây theo contract; GET có actor và permission, no-store. Danh sách dùng page/size 1–50. Return đóng không mutation, closed assets theo retention source. |
| RET-P | POST/PATCH products và categories theo contract Catalog nhận returnPolicy; OrderItemResponse có returnPolicySnapshot | Áp dụng explicit write đã có. Chưa giả định reset bằng null hoặc lấy giá trị raw từ GET detail product. Dùng annotation “chưa đủ dữ liệu raw” khi form cần round-trip. |
| FIN và EXC | Chưa có reporting/query queue và quy trình mới đầy đủ được xác nhận | API/DB cụ thể ở trạng thái đề xuất. Handoff giữ metricKey/timezone/khung kỳ và scope cho FIN; exception source/id/status/owner/SLA cho EXC. Chuẩn bị các frame lỗi và thiếu capability sớm. |

### 10.3. Case duyệt thiết kế bổ sung

| Case | Dữ liệu thử | Kết quả đúng |
| --- | --- | --- |
| QA-14 · Tài chính | Thanh toán tạo trước nửa đêm, thành công sau nửa đêm VN; refund nhiều lần, một khoản thất bại, trên 100 giao dịch | Kỳ tính theo xác nhận địa phương. Số tổng theo server, không cộng failed/COD chưa thu. Drill-down đúng cùng kỳ và bộ lọc. |
| QA-15 · Permission | STAFF chỉ có voucher.read, thiếu product.read, thử URL product và action ghi voucher; chuyển kho gán giữa phiên | Menu đọc theo quyền hiệu lực, CTA ghi ẩn/disable đúng ngữ cảnh, 403 không lộ bản ghi. Hết scope được tải lại. Role seed không thay. |
| QA-16 · Refund | Khách thanh toán trùng; maker có thêm role phê duyệt; hai yêu cầu vượt phần còn khả dụng | SoD chặn tự duyệt, kiểm số tiền và conflict server, không hoàn trùng. COD chưa thu chỉ hủy khoản phải thu. |
| QA-17 · Ngoại lệ | Booking lỗi không có shipmentId, hủy provider UNKNOWN và phí lệch, SLA chưa cấu hình | Row vẫn tra được từ đơn và booking; hủy pending; không tự đóng dưới trạng thái CANCELLED; SLA hiển thị chưa cấu hình. |
| QA-18 · Loyalty | Chương trình hết hạn sau ACCEPTED, lượt đang HANDOVER_PENDING, một lần hoàn replay | Lượt tiếp tục xử lý theo policy, không tự hoàn, chỉ một reversal có liên kết ledger gốc. Hiện snapshot points và số dư đúng actor. |
| QA-19 · Kho và PDF | ADMIN ngoài delegation, warehouse inactive, PDF vượt 20 MiB, file pending scan và return đã đóng | 403/conflict theo scope, giữ version; chặn file sai, không attach khi pending/quarantine, chỉ tải khi đủ quyền, đóng return khóa ghi. |
| QA-20 · Return policy | Product raw không rõ, category đặt SEALED_ONLY nhưng effective có thể chặt hơn, đơn đã tạo trước khi đổi policy | Hai giá trị raw/effective và snapshot có nhãn riêng. Không gửi lại field effective ngầm. Đơn cũ đọc theo snapshot. |

<a id="truy-xuat-frame"></a>

## 11. Ma trận truy xuất chức năng tới frame

Với mỗi dòng, tập {Screen ID}-F* và {Screen ID}-A* ở audit là danh sách cần kiểm của frame IND-EX tương ứng. Cột số lượng đếm vị trí trích từ source, kể cả biểu thức render, không là số hành vi độc lập hay đã nghiệm thu runtime. Rà từng action có thể ghi, kể cả disabled/hidden, confirmation, lỗi và quyền; với action trong tab/overlay chuyển sang frame phụ tương ứng ở mục 4. Các ID feature mới ở mục 10 không thay thế ID Existing.

| Chức năng nguồn | Frame Existing | Field / vị trí hiển thị | Action theo source | Frame phụ được truy vết |
| --- | --- | --- | --- | --- |
| [AUTH-001](ADMIN_UI_FEATURE_INVENTORY.md#auth-001) · Đăng nhập | IND-EX-AUTH-001 | 3 (AUTH-001-F*) | 3 (AUTH-001-A*) | — |
| [APP-001](ADMIN_UI_FEATURE_INVENTORY.md#app-001) · Từ chối truy cập | IND-EX-APP-001 | 0 (APP-001-F*) | 0 (APP-001-A*) | — |
| [APP-002](ADMIN_UI_FEATURE_INVENTORY.md#app-002) · Không tìm thấy | IND-EX-APP-002 | 0 (APP-002-F*) | 0 (APP-002-A*) | — |
| [DASH-001](ADMIN_UI_FEATURE_INVENTORY.md#dash-001) · Dashboard | IND-EX-DASH-001 | 46 (DASH-001-F*) | 22 (DASH-001-A*) | — |
| [PROD-001](ADMIN_UI_FEATURE_INVENTORY.md#prod-001) · Danh sách sản phẩm | IND-EX-PROD-001 | 31 (PROD-001-F*) | 38 (PROD-001-A*) | IND-EX-OVL-001, IND-EX-OVL-002, IND-EX-OVL-003, IND-EX-OVL-004, IND-EX-OVL-005 |
| [PROD-002](ADMIN_UI_FEATURE_INVENTORY.md#prod-002) · Tạo sản phẩm | IND-EX-PROD-002 | 36 (PROD-002-F*) | 21 (PROD-002-A*) | IND-EX-OVL-006, IND-EX-OVL-007 |
| [PROD-003](ADMIN_UI_FEATURE_INVENTORY.md#prod-003) · Chi tiết sản phẩm | IND-EX-PROD-003 | 30 (PROD-003-F*) | 13 (PROD-003-A*) | — |
| [PROD-004](ADMIN_UI_FEATURE_INVENTORY.md#prod-004) · Sửa sản phẩm | IND-EX-PROD-004 | 36 (PROD-004-F*) | 21 (PROD-004-A*) | IND-EX-OVL-008, IND-EX-OVL-009 |
| [PROD-005](ADMIN_UI_FEATURE_INVENTORY.md#prod-005) · Biến thể | IND-EX-PROD-005 | 37 (PROD-005-F*) | 22 (PROD-005-A*) | IND-EX-OVL-010, IND-EX-OVL-011 |
| [CAT-001](ADMIN_UI_FEATURE_INVENTORY.md#cat-001) · Danh mục | IND-EX-CAT-001 | 26 (CAT-001-F*) | 15 (CAT-001-A*) | IND-EX-OVL-012 |
| [CAT-002](ADMIN_UI_FEATURE_INVENTORY.md#cat-002) · Tạo danh mục | IND-EX-CAT-002 | 10 (CAT-002-F*) | 8 (CAT-002-A*) | IND-EX-OVL-013 |
| [CAT-003](ADMIN_UI_FEATURE_INVENTORY.md#cat-003) · Sửa danh mục | IND-EX-CAT-003 | 10 (CAT-003-F*) | 8 (CAT-003-A*) | IND-EX-OVL-014 |
| [BRAND-001](ADMIN_UI_FEATURE_INVENTORY.md#brand-001) · Thương hiệu | IND-EX-BRAND-001 | 24 (BRAND-001-F*) | 21 (BRAND-001-A*) | IND-EX-OVL-015, IND-EX-OVL-016 |
| [CARR-001](ADMIN_UI_FEATURE_INVENTORY.md#carr-001) · Nhà vận chuyển | IND-EX-CARR-001 | 29 (CARR-001-F*) | 24 (CARR-001-A*) | IND-EX-OVL-017, IND-EX-OVL-018 |
| [CARR-002](ADMIN_UI_FEATURE_INVENTORY.md#carr-002) · Chi tiết nhà vận chuyển | IND-EX-CARR-002 | 78 (CARR-002-F*) | 22 (CARR-002-A*) | IND-EX-OVL-019, IND-EX-OVL-020 |
| [INV-001](ADMIN_UI_FEATURE_INVENTORY.md#inv-001) · Danh sách kho | IND-EX-INV-001 | 13 (INV-001-F*) | 10 (INV-001-A*) | IND-EX-OVL-021 |
| [INV-002](ADMIN_UI_FEATURE_INVENTORY.md#inv-002) · Tạo kho | IND-EX-INV-002 | 40 (INV-002-F*) | 17 (INV-002-A*) | — |
| [INV-003](ADMIN_UI_FEATURE_INVENTORY.md#inv-003) · Sửa kho | IND-EX-INV-003 | 40 (INV-003-F*) | 17 (INV-003-A*) | — |
| [INV-004](ADMIN_UI_FEATURE_INVENTORY.md#inv-004) · Reservation | IND-EX-INV-004 | 23 (INV-004-F*) | 11 (INV-004-A*) | — |
| [INV-005](ADMIN_UI_FEATURE_INVENTORY.md#inv-005) · Tồn kho | IND-EX-INV-005 | 134 (INV-005-F*) | 59 (INV-005-A*) | IND-EX-TAB-001, IND-EX-TAB-002, IND-EX-OVL-022, IND-EX-OVL-023, IND-EX-OVL-024, IND-EX-OVL-025, IND-EX-OVL-026 |
| [TAX-001](ADMIN_UI_FEATURE_INVENTORY.md#tax-001) · Cấu hình VAT | IND-EX-TAX-001 | 68 (TAX-001-F*) | 17 (TAX-001-A*) | — |
| [ORD-001](ADMIN_UI_FEATURE_INVENTORY.md#ord-001) · Hàng đợi đổi trả | IND-EX-ORD-001 | 58 (ORD-001-F*) | 22 (ORD-001-A*) | IND-EX-OVL-027, IND-EX-OVL-028 |
| [ORD-002](ADMIN_UI_FEATURE_INVENTORY.md#ord-002) · Danh sách đơn | IND-EX-ORD-002 | 34 (ORD-002-F*) | 18 (ORD-002-A*) | IND-EX-OVL-029 |
| [ORD-003](ADMIN_UI_FEATURE_INVENTORY.md#ord-003) · Chi tiết đơn | IND-EX-ORD-003 | 127 (ORD-003-F*) | 41 (ORD-003-A*) | IND-EX-OVL-030, IND-EX-OVL-031, IND-EX-OVL-032, IND-EX-OVL-033, IND-EX-OVL-034 |
| [PAY-001](ADMIN_UI_FEATURE_INVENTORY.md#pay-001) · Danh sách thanh toán | IND-EX-PAY-001 | 22 (PAY-001-F*) | 16 (PAY-001-A*) | IND-EX-OVL-035 |
| [PAY-002](ADMIN_UI_FEATURE_INVENTORY.md#pay-002) · Nhà cung cấp thanh toán | IND-EX-PAY-002 | 9 (PAY-002-F*) | 2 (PAY-002-A*) | — |
| [PAY-003](ADMIN_UI_FEATURE_INVENTORY.md#pay-003) · Cấu hình nhà cung cấp thanh toán | IND-EX-PAY-003 | 49 (PAY-003-F*) | 9 (PAY-003-A*) | — |
| [PAY-004](ADMIN_UI_FEATURE_INVENTORY.md#pay-004) · Chi tiết thanh toán | IND-EX-PAY-004 | 26 (PAY-004-F*) | 9 (PAY-004-A*) | IND-EX-OVL-036 |
| [SHIP-001](ADMIN_UI_FEATURE_INVENTORY.md#ship-001) · Danh sách vận đơn | IND-EX-SHIP-001 | 36 (SHIP-001-F*) | 22 (SHIP-001-A*) | IND-EX-OVL-037 |
| [SHIP-002](ADMIN_UI_FEATURE_INVENTORY.md#ship-002) · Tạo vận đơn | IND-EX-SHIP-002 | 24 (SHIP-002-F*) | 12 (SHIP-002-A*) | — |
| [SHIP-003](ADMIN_UI_FEATURE_INVENTORY.md#ship-003) · Chi tiết vận đơn | IND-EX-SHIP-003 | 64 (SHIP-003-F*) | 33 (SHIP-003-A*) | IND-EX-OVL-038, IND-EX-OVL-039, IND-EX-OVL-040 |
| [INVCE-001](ADMIN_UI_FEATURE_INVENTORY.md#invce-001) · Danh sách hóa đơn | IND-EX-INVCE-001 | 24 (INVCE-001-F*) | 16 (INVCE-001-A*) | IND-EX-OVL-041 |
| [INVCE-002](ADMIN_UI_FEATURE_INVENTORY.md#invce-002) · Chi tiết hóa đơn | IND-EX-INVCE-002 | 66 (INVCE-002-F*) | 17 (INVCE-002-A*) | IND-EX-OVL-042 |
| [BADGE-001](ADMIN_UI_FEATURE_INVENTORY.md#badge-001) · Danh sách nhãn | IND-EX-BADGE-001 | 11 (BADGE-001-F*) | 5 (BADGE-001-A*) | — |
| [BADGE-002](ADMIN_UI_FEATURE_INVENTORY.md#badge-002) · Tạo nhãn | IND-EX-BADGE-002 | 28 (BADGE-002-F*) | 10 (BADGE-002-A*) | — |
| [BADGE-003](ADMIN_UI_FEATURE_INVENTORY.md#badge-003) · Sửa nhãn | IND-EX-BADGE-003 | 28 (BADGE-003-F*) | 10 (BADGE-003-A*) | — |
| [SIZE-001](ADMIN_UI_FEATURE_INVENTORY.md#size-001) · Danh sách bảng size | IND-EX-SIZE-001 | 10 (SIZE-001-F*) | 5 (SIZE-001-A*) | — |
| [SIZE-002](ADMIN_UI_FEATURE_INVENTORY.md#size-002) · Tạo bảng size | IND-EX-SIZE-002 | 56 (SIZE-002-F*) | 13 (SIZE-002-A*) | — |
| [SIZE-003](ADMIN_UI_FEATURE_INVENTORY.md#size-003) · Sửa bảng size | IND-EX-SIZE-003 | 56 (SIZE-003-F*) | 13 (SIZE-003-A*) | — |
| [ATTR-001](ADMIN_UI_FEATURE_INVENTORY.md#attr-001) · Danh sách thuộc tính | IND-EX-ATTR-001 | 13 (ATTR-001-F*) | 14 (ATTR-001-A*) | IND-EX-OVL-043 |
| [ATTR-002](ADMIN_UI_FEATURE_INVENTORY.md#attr-002) · Tạo thuộc tính | IND-EX-ATTR-002 | 5 (ATTR-002-F*) | 8 (ATTR-002-A*) | IND-EX-OVL-044 |
| [ATTR-003](ADMIN_UI_FEATURE_INVENTORY.md#attr-003) · Sửa thuộc tính | IND-EX-ATTR-003 | 5 (ATTR-003-F*) | 8 (ATTR-003-A*) | IND-EX-OVL-045 |
| [ETA-001](ADMIN_UI_FEATURE_INVENTORY.md#eta-001) · Tuyến dự kiến giao hàng | IND-EX-ETA-001 | 86 (ETA-001-F*) | 8 (ETA-001-A*) | — |
| [CAL-001](ADMIN_UI_FEATURE_INVENTORY.md#cal-001) · Lịch vận hành | IND-EX-CAL-001 | 67 (CAL-001-F*) | 10 (CAL-001-A*) | — |
| [FREE-001](ADMIN_UI_FEATURE_INVENTORY.md#free-001) · Miễn phí vận chuyển | IND-EX-FREE-001 | 13 (FREE-001-F*) | 4 (FREE-001-A*) | — |
| [POL-001](ADMIN_UI_FEATURE_INVENTORY.md#pol-001) · Chính sách vận chuyển | IND-EX-POL-001 | 48 (POL-001-F*) | 8 (POL-001-A*) | — |
| [PROMO-001](ADMIN_UI_FEATURE_INVENTORY.md#promo-001) · Danh sách khuyến mãi | IND-EX-PROMO-001 | 27 (PROMO-001-F*) | 18 (PROMO-001-A*) | IND-EX-OVL-046, IND-EX-OVL-047 |
| [PROMO-002](ADMIN_UI_FEATURE_INVENTORY.md#promo-002) · Tạo khuyến mãi | IND-EX-PROMO-002 | 24 (PROMO-002-F*) | 9 (PROMO-002-A*) | IND-EX-OVL-048, IND-EX-OVL-049 |
| [PROMO-003](ADMIN_UI_FEATURE_INVENTORY.md#promo-003) · Sửa khuyến mãi | IND-EX-PROMO-003 | 24 (PROMO-003-F*) | 9 (PROMO-003-A*) | IND-EX-OVL-050, IND-EX-OVL-051 |
| [VOU-001](ADMIN_UI_FEATURE_INVENTORY.md#vou-001) · Danh sách voucher | IND-EX-VOU-001 | 26 (VOU-001-F*) | 18 (VOU-001-A*) | IND-EX-OVL-052, IND-EX-OVL-053 |
| [VOU-002](ADMIN_UI_FEATURE_INVENTORY.md#vou-002) · Lượt sử dụng voucher | IND-EX-VOU-002 | 18 (VOU-002-F*) | 9 (VOU-002-A*) | — |
| [VOU-003](ADMIN_UI_FEATURE_INVENTORY.md#vou-003) · Tạo voucher | IND-EX-VOU-003 | 7 (VOU-003-F*) | 4 (VOU-003-A*) | — |
| [VOU-004](ADMIN_UI_FEATURE_INVENTORY.md#vou-004) · Sửa voucher | IND-EX-VOU-004 | 7 (VOU-004-F*) | 4 (VOU-004-A*) | — |
| [REV-001](ADMIN_UI_FEATURE_INVENTORY.md#rev-001) · Kiểm duyệt đánh giá | IND-EX-REV-001 | 57 (REV-001-F*) | 35 (REV-001-A*) | IND-EX-OVL-054 |
| [CUS-001](ADMIN_UI_FEATURE_INVENTORY.md#cus-001) · Danh sách khách hàng | IND-EX-CUS-001 | 47 (CUS-001-F*) | 33 (CUS-001-A*) | IND-EX-OVL-055, IND-EX-OVL-056, IND-EX-OVL-057, IND-EX-OVL-058 |
| [CUS-002](ADMIN_UI_FEATURE_INVENTORY.md#cus-002) · Phân khúc khách hàng | IND-EX-CUS-002 | 46 (CUS-002-F*) | 15 (CUS-002-A*) | — |
| [CUS-003](ADMIN_UI_FEATURE_INVENTORY.md#cus-003) · Chi tiết khách hàng | IND-EX-CUS-003 | 117 (CUS-003-F*) | 33 (CUS-003-A*) | IND-EX-TAB-003, IND-EX-TAB-004, IND-EX-TAB-005, IND-EX-TAB-006, IND-EX-TAB-007, IND-EX-OVL-059, IND-EX-OVL-060, IND-EX-OVL-061, IND-EX-OVL-062 |
| [USER-001](ADMIN_UI_FEATURE_INVENTORY.md#user-001) · Danh sách nhân viên | IND-EX-USER-001 | 30 (USER-001-F*) | 36 (USER-001-A*) | IND-EX-OVL-063, IND-EX-OVL-064, IND-EX-OVL-065 |
| [USER-002](ADMIN_UI_FEATURE_INVENTORY.md#user-002) · Chi tiết nhân viên | IND-EX-USER-002 | 78 (USER-002-F*) | 27 (USER-002-A*) | IND-EX-TAB-008, IND-EX-TAB-009, IND-EX-TAB-010, IND-EX-OVL-066, IND-EX-OVL-067, IND-EX-OVL-068 |
| [AUD-001](ADMIN_UI_FEATURE_INVENTORY.md#aud-001) · Nhật ký audit | IND-EX-AUD-001 | 20 (AUD-001-F*) | 17 (AUD-001-A*) | IND-EX-OVL-069 |

### Truy xuất từ frame Existing sang các frame được duyệt riêng

| Điểm mở Existing | Chức năng đang dùng phải giữ | Frame mới | Phân loại và ranh giới |
| --- | --- | --- | --- |
| DASH-001 | KPI và panel điều hướng của nguồn hiện hữu, tránh diễn giải KPI sai | FIN-101/102 | BACKEND_REQUIRED cho reporting, dữ liệu thật và drill-down. |
| Shell, AuthGuard, RoleGuard, APP-001, INV-004, USER-002 | Phiên, quyền hiệu lực, GLOBAL/kho và 403 | ACC-101/102 | UI_ENHANCEMENT giữ policy Backend. |
| ORD-001/003 và PAY-004 | Thu COD, Return settlement, lịch sử payment/transactions | REF-100–105 | BACKEND_READY panel đọc, BACKEND_REQUIRED workflow ngoài đổi trả. |
| ORD-002/003, SHIP-001/003 | Attention, booking/cancellation, cập nhật provider, audit | EXC-101–104 | BACKEND_REQUIRED queue, assignment, lịch sử và SLA mới. |
| CUS-003 và Membership tab | Ledger, adjustment/approval và read redemption detail | LOY-101–107 | BACKEND_READY pilot quà/lượt, EXISTING ledger, BACKEND_REQUIRED dữ liệu assignment/thống kê chưa có. |
| USER-002, INV-004 và INV-001 | GLOBAL override/role, capability giữ hàng theo kho, danh sách kho | WH-101/102 | BACKEND_READY cho gán/gỡ kho; tách quản trị mapping role. |
| ORD-001/003 | Return detail, text evidence, audit | PDF-101–103 | BACKEND_READY chỉ cho PDF của Return. |
| PROD-002/003/004, CAT-002/003 và ORD-003 | Product/category editor và order snapshot; Backend resolve return policy | RET-P101–103 | BACKEND_READY cho field/đọc đã xác minh; raw/reset thiếu hợp đồng là BACKEND_REQUIRED. |

### Khóa nghĩa vụ và trạng thái duyệt

- Existing và frame phụ dùng lại hành vi ở SHA audit. Quyết định giờ đã xác nhận; phần “chờ duyệt” chỉ dùng cho ý tưởng ngoài phạm vi đã chọn.
- Frame được duyệt thiết kế chỉ chuyển sang yêu cầu triển khai khi có xác nhận API, rule, quyền và kết quả test. Giữ chú thích BACKEND_REQUIRED khi chưa có. FUTURE_SCOPE không trộn với batch Existing.
- Các khoảng U ở mục 19 của audit vẫn mở. Ưu tiên test runtime cho provider hoàn tiền, chính sách quan sát SLA, quyền effective theo tài khoản/kho, chứng từ private và vai trò pilot Loyalty.
