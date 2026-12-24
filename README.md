# Smart Fitness Split V5

Ứng dụng React Native và Expo để quản lý lịch tập, ghi tiến độ và chia sẻ bài viết. Docker chạy MySQL và API Express. Expo chạy trực tiếp trên máy tính.

## Chạy trên Windows

1. Mở Docker Desktop, đợi Engine chạy. Dùng Node.js 24 trên laptop và Expo Go trên điện thoại.
2. Mở terminal tại thư mục có `compose.yaml` và chạy **`npm.cmd start`**. Lệnh này đợi MySQL và API sẵn sàng rồi khởi động Expo. Nếu thiếu thư viện mobile, trình khởi động cài chúng từ tệp khóa. Bạn cũng có thể nhấp đúp **CHAY-APP.bat** hoặc **CHAY-APP.vbs**.
3. Giữ terminal mở, kết nối hai thiết bị cùng Wi-Fi rồi quét mã QR trong terminal hoặc trên [trang QR](http://localhost:8082) bằng Camera iPhone hoặc Expo Go trên Android. Nếu cổng bận, dùng địa chỉ được in trong terminal.
4. Nhấn **Ctrl+C** để dừng Expo. MySQL và API tiếp tục chạy. Khi hai dịch vụ đã chạy sẵn, dùng **`npm.cmd run mobile`** để mở lại Expo. Dừng nhóm **smartfitness-v5** trong Docker Desktop khi không dùng máy chủ nữa.

**Dùng iPhone thật** cần đăng nhập cùng tài khoản Expo trên điện thoại và máy tính. Sau khi cài thư viện mobile, kiểm tra bằng `npm.cmd run expo:whoami` tại thư mục gốc. Nếu chưa đăng nhập hoặc tên tài khoản khác, chạy `npm.cmd run expo:login` và đăng nhập trên trình duyệt. Sau đó mở lại Expo bằng `npm.cmd run mobile` và quét mã QR mới.

Mở [trang quản trị](http://localhost:3000/admin) bằng `ADMIN_KEY` trong `.env.docker`. Kiểm tra [trạng thái API](http://localhost:3000/health). Xem [hướng dẫn Docker](docs/DOCKER.md) nếu IP Wi-Fi thay đổi.

## Quản trị

Mục Thành viên quản lý thông tin tài khoản và trạng thái khóa. Admin quản lý hệ thống, kiểm duyệt cộng đồng, cấu hình quy tắc chung và danh mục. Lịch tập, chỉ số và nhật ký cá nhân chỉ được quản lý trong ứng dụng của thành viên. Kho bài tập hiển thị ảnh tham khảo giống app và hỗ trợ ảnh tải riêng. Sau khi sửa admin hoặc API, chạy `npm.cmd run docker:up` rồi tải lại trang quản trị.

## Tin nhắn và thông báo

Nếu vừa cập nhật backend, chạy `npm.cmd start` để Docker dựng lại API và tự thêm bảng dữ liệu. Giữ nguyên volume MySQL. Mở lại dự án trong Expo Go.

- Chạm **Tin nhắn** (bong bóng hội thoại) trên thanh trên cùng. Tìm tên hoặc tài khoản, chọn người nhận rồi gửi tin văn bản. Bạn cũng có thể chạm biểu tượng máy bay giấy cạnh tác giả bài viết hoặc trong danh sách thành viên.
- Chạm **Thông báo** (chuông) để xem lượt thích, bình luận, phản hồi và người theo dõi mới. Chạm một mục để xem bài viết, bình luận hoặc bài của người theo dõi. **Đọc tất cả** áp dụng cho thông báo cộng đồng. Tin nhắn được đánh dấu đã xem khi mở cuộc trò chuyện.
- Chuyển sang **Lịch tập** trong chuông để xem các nhắc nhở đã lưu. Tin nhắn và tương tác cộng đồng hiển thị trong ứng dụng, chưa gửi thông báo đẩy khi đóng app.

Để thử, mở cùng mã QR trên hai điện thoại cùng Wi-Fi, đăng nhập hai tài khoản khác nhau và gửi tin qua lại. Tin nhắn được lưu trên máy chủ và API chỉ cho hai người tham gia xem. Nội dung chưa mã hóa đầu cuối.

## Lệnh tùy chọn cho lập trình viên

| Khi cần | Lệnh |
|---|---|
| Chạy MySQL và API trong Docker, sau đó mở Expo trong terminal | `npm.cmd start` |
| Chỉ mở Expo và trang QR | `npm.cmd run mobile` |
| Chỉ chạy MySQL và API trong Docker | `npm.cmd run docker:up` |
| Gỡ container và giữ volume dữ liệu | `npm.cmd run docker:down` |
| Chạy trực tiếp trên Windows | `CHAY-LOCAL.bat` hoặc `npm.cmd run start:local` |
| Cài thư viện Backend cho kiểm thử local | `npm.cmd --prefix backend ci` |
| Kiểm thử và chạy mô phỏng | `npm.cmd test` và `npm.cmd run demo` |

## Tìm mã nguồn

| Thư mục | Nội dung |
|---|---|
| [backend/server.js](backend/server.js) | Điểm khởi động API |
| [backend/src](backend/src) | Lịch tập và tác vụ nền trong `fitness/`, bài viết, tin nhắn và thông báo trong `community/`, lưu dữ liệu trong `database/` |
| [backend/admin](backend/admin) | Giao diện quản trị |
| [backend/sql](backend/sql) | Bảng dữ liệu, view và truy vấn Workbench |
| [backend/tests](backend/tests) · [backend/scripts](backend/scripts) | Kiểm thử, mô phỏng và chuyển SQLite sang MySQL |
| [mobile/src/App.js](mobile/src/App.js) | Đăng nhập, hồ sơ và điều hướng |
| [mobile/src/screens](mobile/src/screens) | Màn hình tập luyện, tiến độ, cộng đồng và hộp thư |
| [mobile/src/components](mobile/src/components) | Giao diện dùng chung, đồng hồ và minh họa động tác |
| [mobile/src/services](mobile/src/services) | Gọi API, WebSocket, tải tệp và nhắc lịch |
| [mobile/src/data](mobile/src/data) · [mobile/assets](mobile/assets) | Danh sách URL ảnh bài tập và âm thanh |
| [mobile/start.js](mobile/start.js) | Khởi động Expo và trang QR trên máy tính |
| [scripts](scripts) | Khởi động Docker, chạy local và nhập dữ liệu cũ |

## Tài liệu

- [Docker và MySQL](docs/DOCKER.md)
- [Chạy local, trình diễn và tra cứu API](docs/LOCAL.md)
- [Nhập dữ liệu từ phiên bản cũ](docs/BAT-DAU.txt)
- [Triển khai máy chủ](docs/DEPLOY.md)

Docker dùng `.env.docker` và các volume riêng. Chế độ local dùng `backend/.env`, `backend/.mysql.json` nếu có, hoặc SQLite tại `backend/fitness.db`. Giữ riêng các tệp chứa khóa và sao lưu cơ sở dữ liệu cùng ảnh, video trước khi chuyển máy.
