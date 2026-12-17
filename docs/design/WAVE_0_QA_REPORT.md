# Wave 0 · QA

Ứng dụng kiểm thử dùng Node 24.22.3, npm 11.19.1, Vitest và Chromium. Playwright chỉ bắt request trong browser test. Backend CI chạy riêng theo ci/backend-ref với MariaDB, Redis và fixture trong ci/.

| Cổng | Cách chạy |
| --- | --- |
| Lint / typecheck | npm run lint và npm run typecheck |
| Unit / component | npm test. Thêm ca timezone, null, VND, số lượng, phần trăm và ID |
| Integration | bash ci/test-with-backend.sh và checkout Backend 1bcf01fd45346a6b3875047b31fc65790e5674ea |
| Production build | npm run build với VITE_API_BASE_URL=/api/v1 cho browser test |
| Chromium / axe | npx playwright install chromium, sau đó npm run test:e2e |
| Visual | [Báo cáo hình ảnh](WAVE_0_VISUAL_REGRESSION_REPORT.md) |
| CI | Admin Web CI chạy frontend, Vitest với Backend, image smoke và UI |

Browser kiểm tra role, quyền giữ tồn, đăng nhập/deep link, refresh và hết phiên, đăng xuất, 403, menu dòng, bàn phím và modal. Tích hợp external provider và đối soát tài chính thật nằm ngoài phạm vi.

## Kết quả kiểm thử tại thời điểm mở PR

- Clean npm ci trên Node và npm đúng phiên bản repo: 383 package được cài.
- Production build cục bộ hoàn tất. Vite báo bundle ứng dụng chính vượt cảnh báo 500 kB. Cảnh báo đã có ở baseline.
- Chromium E2E: 11/11, gồm sáu kích thước desktop/mobile và kiểm tra axe trong account menu.
- Preview dùng API thật và cơ sở dữ liệu synthetic cách ly. Smoke Chromium quan sát login 200, trang Products, refresh bằng HttpOnly cookie sau reload và logout thành công.
- Vitest cục bộ khi chưa seed: 239 test đạt, 29 API test bỏ qua, một suite auth dừng ở bước kiểm tra fixture. Job tests trên lần CI đầu đã đạt khi dùng Backend ghim và seed đủ fixture.
- Lần CI đầu frontend, image và ui fail. Test cấu hình Node mới cần DOM types cho callback Playwright phía browser. Đã bổ sung lib và chạy lại pipeline theo commit mới. Trạng thái từng job xem trên PR.

[PR #97](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/pull/97) · [CI lần đầu](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/actions/runs/50041719018)

## Sửa lỗi từ kiểm thử

- Smoke 390 px với Backend cách ly phát hiện bộ lọc đối tác vận chuyển rộng 504 px khi nằm trong trang 390 px. TableToolbar dùng flex wrap cho nhóm filter và action. Bổ sung ca Playwright để giữ ba Select trong viewport.
- Job image và UI chạy đạt sau khi thêm DOM types. Job frontend lần hai còn quy tắc import type của axe, đã chuyển sang import type tường minh. Kết quả lần cuối theo commit mới nhất trên PR.
- Chẩn đoán GitHub reporter xác nhận lỗi còn lại của ca đối tác vận chuyển là selector heading khớp cả tiêu đề trang và heading danh sách rỗng. Đã chọn đúng heading cấp 1 và tiếp tục đợi danh sách ổn định trước khi đo.
- Preview thực tế đạt smoke 34 route tại 390 px. Kích thước trang của đối tác vận chuyển về 390 px sau sửa. Pilot Dashboard giữ 11 request API ở cả hai bản với cùng fixture.
