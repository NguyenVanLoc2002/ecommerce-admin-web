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
