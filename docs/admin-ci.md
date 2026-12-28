# Admin Web CI

Workflow chạy khi mở hoặc cập nhật PR vào `dev`/`main` và khi push hai nhánh này. Job `admin-ci` tổng hợp kết quả của kiểm tra frontend, toàn bộ Vitest và smoke image. Workflow dùng `contents: read`. Image được build trên runner.

## Checkout sạch

Dùng Node trong `.nvmrc` và npm đi kèm theo `ci/npm-version`. Chạy từ thư mục gốc của một clone mới.

```bash
nvm install
nvm use
node --version
test "$(npm --version)" = "$(cat ci/npm-version)"
git status --short --branch
git rev-parse HEAD

cache=$(mktemp -d)
npm_config_cache="$cache" npm ci
git diff --exit-code -- package-lock.json
npm_config_cache="$cache" npm ci
git diff --exit-code -- package-lock.json
rm -r "$cache"

npm run lint
npm run typecheck
VITE_APP_TITLE='Quản trị LOCEN STUDIO' npm run build
```

Lint giữ `--max-warnings 0`. Nếu lint lỗi, tiếp tục typecheck, build, test và image để mỗi gate có kết quả riêng. Khi cần cập nhật lockfile, review diff của `npm install --package-lock-only`, gồm cả các gói optional theo OS/CPU, rồi kiểm tra lại với `npm ci` từ clone sạch.

## Vitest với backend cô lập

Cần JDK 17, Docker, Bash, jq và Python 3. Dùng checkout Backend riêng và để trống cổng `8080`. SHA trong `ci/backend-ref` chứa bản merge của Backend #77 (`d55ada2a234ace8d7d3ce068a5edb5dabd2d9039`). Khi đổi SHA, xác minh tổ tiên này và chạy lại 9 ca auth của Admin #8 cùng toàn bộ Vitest. [Backend PR #77](https://github.com/NguyenVanLoc2002/ecommerce-backend/pull/77) · [Admin PR #46](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/pull/46) · [Admin #8](https://github.com/NguyenVanLoc2002/ecommerce-admin-web/issues/8)

```bash
backend_dir=../backend-admin-ci
git clone https://github.com/NguyenVanLoc2002/ecommerce-backend.git "$backend_dir"
git -C "$backend_dir" switch --detach "$(cat ci/backend-ref)"
git -C "$backend_dir" rev-parse HEAD
(cd "$backend_dir" && bash ./mvnw -B -DskipTests package)

export CI_JUNIT_REPORT=test-results/vitest.xml
bash ci/test-with-backend.sh "$backend_dir"
python3 ci/check-auth-junit.py "$CI_JUNIT_REPORT"
```

Script tạo MariaDB và Redis riêng, chỉ mở cổng loopback, chạy và validate migration Flyway trên DB mới. Hibernate dùng kiểu JDBC `CHAR` cho UUID và `ddl-auto=none` trong sandbox vì Hibernate validate ở SHA đã pin nhận cột JSON của MariaDB 11.4 là LONGTEXT. Flyway quản lý schema của fixture. Sau khi backend báo khỏe, script nạp một tài khoản Admin tổng hợp vào các bảng hiện có, chạy `npm test`, rồi dọn process, container và volume của lần chạy. Các dịch vụ email, lưu trữ, vận chuyển và thanh toán bên ngoài tắt trong sandbox.

Để xác nhận fixture là bắt buộc, chạy lệnh dưới khi `8080` trống. Cả 9 ca phải lỗi kết nối và lệnh phải trả mã khác 0.

```bash
E2E_ADMIN_EMAIL=admin-ci@example.test E2E_ADMIN_PASSWORD=unused-offline-password \
  CI_JUNIT_REPORT=test-results/auth-offline.xml \
  npm test -- src/features/auth/__tests__/login.api.test.ts
```

## Image và smoke

```bash
docker build --iidfile /tmp/admin-image.iid -t admin-web:ci .
bash ci/smoke-image.sh admin-web:ci
```

Smoke khởi động image trên loopback và kiểm tra `/login`, `/orders/fixture-order`, JavaScript được tham chiếu trong HTML và một asset thiếu. Route phải trả cùng HTML, JavaScript phải có MIME phù hợp và asset thiếu phải trả HTTP 404. Nếu môi trường Docker dùng CA tổ chức cho HTTPS, truyền CA bằng `--secret id=npm_ca,src=/path/to/ca.crt`. Các giá trị `VITE_*` được nhúng công khai khi build.

Actions lưu JUnit, image ID và kết quả smoke. Lấy SHA và URL run từ trang Actions của PR.
