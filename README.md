# Smart Fitness Split V5

Báo cáo chuyên đề môn Ngôn ngữ kịch bản. Ứng dụng tạo lịch tập theo số buổi và dụng cụ, ghi nhật ký, theo dõi tiến độ và tự dời lịch khi bỏ lỡ buổi tập. Thành viên có thể đăng bài, nhắn tin và nhận thông báo. Trang quản trị dùng để quản lý tài khoản, kiểm duyệt bài viết, chỉnh kho bài tập và mô phỏng các quy tắc tự động.

## Chạy thử trên Windows

Cài [Node.js 24](https://nodejs.org/) trên máy tính và [Expo Go](https://expo.dev/go) tương thích SDK 58 trên điện thoại. Lần đầu cần Internet để tải thư viện. Mở PowerShell tại thư mục chứa `package.json` và `compose.yaml`. Chọn **một** trong các cách sau.

| Cách chạy | Khởi động | Nơi lưu dữ liệu |
|---|---|---|
| Cùng Wi-Fi, không cần Docker | Nhấp đúp **CHAY-LOCAL.bat** | SQLite trong `backend/fitness.db` khi chưa cấu hình MySQL riêng |
| Cùng Wi-Fi, dùng Docker | Mở Docker Desktop, đợi Engine sẵn sàng rồi chạy `npm.cmd start` | MySQL trong Docker |
| Điện thoại dùng 4G/5G | Mở Docker Desktop rồi nhấp đúp **CHAY-4G.bat** | Dùng chung MySQL với chế độ Docker |

1. Giữ cửa sổ chạy mở. Với Wi-Fi, dùng cùng mạng riêng trên hai thiết bị. Với 4G, đợi trang QR của phiên mới tự mở.
2. Quét mã trong terminal hoặc trên trang QR bằng **Expo Go → Scan QR Code** trên Android hoặc **Camera** trên iPhone. Nếu Expo Go yêu cầu đăng nhập, xem [xử lý kết nối](#xử-lý-kết-nối).
3. Chọn **Tạo tài khoản mới**, nhập thông tin mẫu và giải phép tính xác nhận. Mỗi cơ sở dữ liệu mới bắt đầu với danh sách thành viên trống.
4. Mở [trang quản trị](http://localhost:3000/admin) trên máy tính. Dùng `ADMIN_KEY` trong `backend/.env` khi chạy local hoặc `.env.docker` khi chạy Docker và 4G. Trình khởi động tự tạo tệp này lần đầu.

Nhấn **Ctrl+C** để kết thúc phiên. Với Docker, API và MySQL vẫn chạy. Dùng `npm.cmd run docker:down` để dừng và gỡ container mà vẫn giữ dữ liệu. Dừng API hiện tại trước khi đổi giữa local và Docker vì cả hai dùng cổng 3000.

### Chạy local bằng terminal

Các lệnh sau tương đương lần chạy đầu của `CHAY-LOCAL.bat`.

```powershell
npm.cmd run setup
npm.cmd run start:local
```

### Docker và 4G

- `npm.cmd start` dựng API, đợi MySQL và API sẵn sàng rồi chạy Expo trên máy tính. Nếu thiếu thư viện mobile, trình khởi động tự cài từ tệp khóa. Mở [trang QR Wi-Fi](http://localhost:8082) hoặc dùng cổng hiển thị trong terminal.
- `CHAY-4G.bat` đóng gói ứng dụng cho Android và iOS, kiểm tra hai bản qua Cloudflare Tunnel rồi mở `mobile/.expo/qr-4g.html`. Ai có liên kết đều có thể tải ứng dụng và truy cập các API công khai trong phiên. Chỉ chia sẻ với người thử, dùng dữ liệu mẫu và nhấn **Ctrl+C** khi xong. Mỗi lần đổi mã nguồn, chạy lại và quét mã QR mới.
- Docker giữ dữ liệu trong các volume `mysql_data`, `community_media` và `mysql_tls`. Giữ nguyên `.env.docker` khi dùng lại volume. Khi sao lưu, giữ cả cơ sở dữ liệu và tệp ảnh, video. Giữ riêng khóa truy cập, tệp `.env` và dữ liệu người dùng.

## Kiểm thử và trình diễn

Nếu chưa chạy `npm.cmd run setup`, cài thư viện kiểm thử một lần bằng `npm.cmd --prefix backend ci`.

```powershell
npm.cmd test
npm.cmd run demo
```

Bản mô phỏng in lịch 4 buổi, kết quả dời buổi, đổi lịch khi mưa và điều chỉnh mức tạ bằng dữ liệu mẫu. Xem [kịch bản trình diễn và danh sách API](backend/README.md) để thử thêm tin nhắn, thông báo, kiểm duyệt và các tác vụ theo giờ.

## Cấu trúc mã nguồn

| Thư mục | Nội dung |
|---|---|
| [backend/](backend/) | Máy chủ Express, quản trị, SQL, WebSocket, tác vụ nền và kiểm thử |
| [mobile/](mobile/) | Ứng dụng React Native, Expo, màn hình, dịch vụ và tài nguyên |
| [scripts/](scripts/) | Khởi động local, Docker và [chia sẻ qua 4G](scripts/4g/) |

## Xử lý kết nối

- Kiểm tra [trạng thái API](http://localhost:3000/health) trên máy tính. Với Docker, xem `npm.cmd run docker:status` và `npm.cmd run docker:logs`. Chạy `npm.cmd run docker:up` sau khi sửa backend. Khi API đã hoạt động, `npm.cmd run mobile` chỉ mở lại Expo và trang QR.
- Nếu điện thoại không truy cập được qua Wi-Fi, kiểm tra địa chỉ IPv4 của máy tính bằng `ipconfig` và tường lửa mạng riêng. Dùng địa chỉ hiện trong terminal nếu cổng Expo hoặc trang QR đã thay đổi.
- Nếu iPhone yêu cầu xác minh Expo, chạy `npm.cmd run expo:whoami` sau khi cài thư viện mobile. Dùng `npm.cmd run expo:login` để đăng nhập cùng tài khoản với Expo Go, sau đó khởi động lại Expo.
