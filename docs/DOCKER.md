# Smart Fitness Split · Docker cho máy chủ và Expo trong terminal

Nhóm `smartfitness-v5` có hai dịch vụ. MySQL (`db`) lưu dữ liệu. Express (`api`) phục vụ API, trang quản trị và WebSocket. Expo Metro cùng trang QR chạy trực tiếp trên Windows. Chỉ dùng trên mạng riêng tin cậy.

## 1. Chuẩn bị

- Mở Docker Desktop, đợi Engine chạy. Cài Node.js 24 trên laptop và Expo Go trên điện thoại.
- Đóng Expo cũ và API chạy riêng trên Windows nếu có. MySQL trên Windows có thể tiếp tục dùng cổng 3306.
- Để điện thoại và laptop dùng cùng Wi-Fi. Cho phép Node.js trên mạng riêng nếu Windows hỏi quyền kết nối.

## 2. Chạy ứng dụng

Mở Terminal trong VS Code tại thư mục chứa `compose.yaml`, sau đó chạy lệnh sau.

```powershell
npm.cmd start
```

Lệnh này dùng lại `.env.docker` và các volume hiện có, dựng lại API nếu cần, đợi cả hai dịch vụ sẵn sàng rồi mở Expo trong terminal. Khi nâng cấp từ bản ba container, trình khởi động gỡ riêng container Expo cũ `smartfitness-v5-mobile-1` để giải phóng cổng. Mã nguồn mobile ở trên laptop. Lần đầu có thể cần Internet để cài thư viện.

Quét mã QR trong terminal hoặc mở [trang QR trên laptop](http://localhost:8082/). Dùng Camera iPhone hoặc Expo Go trên Android. Nếu 8081 hoặc 8082 bận, trình khởi động có thể dùng 8083 cho Expo và 8084 cho trang QR. Xem địa chỉ hiện trong terminal. Khi đổi mạng, khởi động lại Expo hoặc nhập IPv4 Wi-Fi của laptop trên trang QR.

Nhấn **Ctrl+C** để dừng Expo và trang QR. API và MySQL vẫn chạy trong Docker. Khi hai dịch vụ đã chạy, mở lại Expo bằng **`npm.cmd run mobile`**. Nếu chỉ bấm Start trong Docker Desktop, bạn vẫn cần chạy lệnh này. Nhấp đúp **CHAY-APP.bat** hoặc **CHAY-APP.vbs** để mở terminal chạy cả quy trình và tự mở trang QR.

- API: http://localhost:3000/health
- Admin: http://localhost:3000/admin — dùng `ADMIN_KEY` trong `.env.docker`.
- MySQL Workbench: tạo kết nối Standard TCP/IP, host `127.0.0.1`, port `3307`, user `fitness`, password lấy từ `MYSQL_PASSWORD` trong `.env.docker`, schema `smart_fitness`. Bật SSL Mode Require hoặc xác minh CA của container. Backend tự xác minh CA riêng của MySQL và không cấp phép tải khóa RSA tùy ý qua mạng.

Không gửi hoặc commit `.env.docker`. Không sửa mật khẩu MySQL trong file sau khi volume đã khởi tạo trừ khi đồng thời đổi tài khoản trong database. Giữ file khi sao lưu hoặc khôi phục.

## 3. Các lệnh tùy chọn

| Lệnh | Mục đích |
|---|---|
| `npm.cmd start` | Chạy MySQL và API trong Docker, sau đó mở Expo trong terminal |
| `npm.cmd run mobile` | Chỉ chạy Expo và trang QR trên laptop |
| `npm.cmd run setup:mobile` | Cài lại thư viện mobile theo tệp khóa |
| `npm.cmd run docker:up` | Dựng và chạy riêng MySQL và API |
| `npm.cmd run docker:status` | Xem trạng thái container |
| `npm.cmd run docker:logs` | Theo dõi log máy chủ |
| `npm.cmd run docker:down` | Gỡ container API và MySQL, giữ các volume |
| `npm.cmd run start:local` | Chạy cả API và Expo trên máy theo cấu hình riêng trong `backend/.env` |

Sửa giao diện trong `mobile/src` sẽ được Expo cập nhật trực tiếp. Khi thay đổi backend, chạy lại `npm.cmd run docker:up`. API tự kiểm tra và thêm các bảng còn thiếu khi khởi động.

## 4. Dữ liệu và cấu hình cũ

Trên máy đã chạy Docker, tách Expo khỏi Docker giữ nguyên cơ sở dữ liệu hiện tại. Khi cài mới trên máy khác, Docker tạo cơ sở dữ liệu riêng và không tự nhập dữ liệu từ MySQL Windows hoặc SQLite. `backend/.env`, database cũ và thư mục `backend/community-media` được giữ nguyên. Docker sử dụng volume `mysql_data`, `community_media` và `mysql_tls`; không dùng chung file media với bản cũ. Muốn chuyển dữ liệu cũ, cần sao lưu và nhập database cùng media đúng thời điểm. Không chạy đồng thời hai API dùng cùng dữ liệu, không dùng `docker compose down -v` hoặc xóa các volume khi muốn giữ dữ liệu.

Nếu muốn kết nối OpenWeather/Telegram, thêm `WEATHER_KEY`/`BOT_TOKEN` vào `.env.docker`, sau đó chạy `npm.cmd run docker:up`. Không chạy hai bot polling cùng token.

## 5. Nếu không chạy được

- Nếu iPhone báo chưa đăng nhập Expo CLI, nhấn Ctrl+C ở terminal chạy Expo. Giữ nguyên MySQL và API. Tại thư mục chứa `compose.yaml`, chạy `npm.cmd run expo:whoami` để kiểm tra tên tài khoản. Nếu cần, chạy `npm.cmd run expo:login` và đăng nhập trình duyệt bằng cùng tài khoản với Expo Go. Chạy lại `npm.cmd run mobile` rồi quét mã mới.
- Expo CLI cần kết nối tới `api.expo.dev` để xác minh tài khoản. Nếu trước đây đã bật chế độ offline trong PowerShell, chạy `Remove-Item Env:EXPO_OFFLINE -ErrorAction SilentlyContinue` trong terminal đó trước khi khởi động lại Expo.
- `docker` không được nhận diện: cài Docker Desktop, mở lại terminal.
- Docker daemon chưa chạy: mở Docker Desktop, đợi engine khởi động.
- Port 3000 đã được dùng: dừng API local rồi thử lại.
- Nếu phiên bản Docker cũ còn chạy Expo, chạy `npm.cmd start` một lần. Kiểm tra bằng `npm.cmd run docker:status` hoặc vào Docker Desktop → Containers → smartfitness-v5.
- Nếu Docker Desktop báo lỗi quyền nhưng API đã chạy và [trang kiểm tra](http://localhost:3000/health) trả về `ok`, có thể chạy riêng `npm.cmd run mobile`.
- Nếu trang QR hiện nhưng điện thoại không kết nối được, kiểm tra IP Wi-Fi và tường lửa mạng riêng cho cổng Expo cùng cổng 3000. App suy ra địa chỉ API từ địa chỉ Expo. Kiểm tra `EXPO_PUBLIC_API_URL` trong `mobile/.env` hoặc `mobile/.env.local` nếu từng cấu hình thủ công.
- Nếu gặp lỗi, xem terminal hoặc thẻ Logs trong Docker Desktop. Không xóa volume để thử sửa lỗi.

Khi đưa ra Internet, cấu hình HTTPS/WSS, giới hạn Admin, tường lửa và sao lưu theo `DEPLOY.md`. Không công khai cổng MySQL.
