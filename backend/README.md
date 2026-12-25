# Kịch bản trình diễn và API

Xem [hướng dẫn khởi động](../README.md) để chạy ứng dụng. Các lệnh dưới đây chạy từ thư mục gốc. Dùng tài khoản mẫu khi trình diễn.

## Lịch tập và tiến độ

- Trong **Hồ sơ**, chạm vào ảnh đại diện hoặc chọn **Thêm ảnh** / **Đổi ảnh**. Chọn ảnh trong thư viện và cắt vuông. Ảnh được lưu ngay, độc lập với nút **Lưu hồ sơ**. Thành viên đã đăng nhập có thể thấy ảnh trong Cộng đồng và Tin nhắn. Chọn **Gỡ ảnh** để quay về chữ cái đầu của tên.
- Chọn 4 buổi, Tạ đơn, Xà đơn, Hồ bơi. Bảy ngày tính từ lúc tạo lịch lần lượt là thân trên, bơi, nghỉ, thân dưới, nghỉ, bơi, nghỉ. Bỏ Hồ bơi để chuyển sang vòng thân trên và thân dưới. Để trống thiết bị để thử các bài không cần dụng cụ.
- Chạm ngày trong lịch, chọn Tuần sau để xem thêm 7 ngày. Chạm tên bài để mở hướng dẫn. Tìm “lung” trong Kho bài để thử tìm không dấu.
- Chọn Bắt đầu buổi tập, nhập kg, lần và RPE thực tế từng bài. Nhấn +1 hiệp để chạy thời gian nghỉ. Thử tạm dừng, đặt lại, chuyển qua tab Đồng hồ để bấm giờ tự do, rồi chọn Tiếp tục buổi tập. Chế độ bấm giờ mới thay thế bộ đếm hiện tại. Chuông và rung hoạt động khi ứng dụng đang mở, tùy cài đặt thiết bị.
- Khi đã ghi ít nhất một hiệp, chọn Lưu và kết thúc. Một ngày chỉ ghi một buổi. Các bài còn 0 hiệp được tính là chưa hoàn thành. Tiến độ hiển thị số hiệp 7 ngày, nhật ký, mét bơi và biến động cơ thể. Hồ sơ cho phép cập nhật cân nặng, giờ tập, dụng cụ và số ngày.
- Dùng tài khoản thử thứ hai để bấm Dời sang mai. Hệ thống giữ dấu buổi lỡ và đẩy từng buổi liên tiếp đến ngày nghỉ gần nhất. Mở chuông để xem lịch sử.
- Dùng tab Quy tắc & mô phỏng trong admin để thử mưa, dời lịch, tăng mức tập và nhắc lịch trên dữ liệu mẫu.
- Chạy `npm.cmd run demo` để xem kết quả dời lịch, đổi buổi khi mưa và tăng mức tạ trên dữ liệu mẫu.

## Cộng đồng và tin nhắn

1. Đăng nhập hai tài khoản trên hai điện thoại dùng chung API. Tài khoản thứ nhất đăng bài kèm một ảnh JPEG, PNG, WebP (tối đa 8 MB) hoặc một video MP4, MOV (tối đa 40 MB).
2. Tài khoản thứ hai theo dõi tác giả, thích bài và bình luận. Trên máy thứ nhất, chạm biểu tượng chuông rồi mở thông báo để đi đến bài viết.
3. Mở **Tin nhắn**, tìm tên người nhận và gửi tin văn bản. Mở cuộc trò chuyện trên máy người nhận để kiểm tra số tin chưa đọc. Ứng dụng đồng bộ qua WebSocket và tải nội dung qua API có xác thực.
4. Trong Expo Go, mở **Hồ sơ → Mô phỏng tin nhắn sau 15 giây** để thử thông báo cục bộ. Thông báo đẩy cho tin nhắn thật cần bản ứng dụng riêng có cấu hình dịch vụ push. Nội dung tin nhắn không được mã hóa đầu cuối.
5. Thử báo cáo bài viết hoặc tài khoản, sau đó mở [trang quản trị](http://localhost:3000/admin) để xem kết quả.

## Quản trị

- **Thành viên** cho phép tìm kiếm, lọc và khóa hoặc mở khóa tài khoản. Admin nhập lý do từ 1 đến 300 ký tự rồi chọn thời hạn. Mặc định là 24 giờ. Có thể tùy chỉnh từ 1 phút đến 365 ngày hoặc chọn mở khóa thủ công. Thành viên thấy lý do và hạn khóa khi bị đăng xuất hoặc khi thử đăng nhập với mật khẩu đúng. Đến hạn, máy chủ mở khóa và xóa lý do cũ. Thành viên cần đăng nhập lại. Admin vẫn có thể mở khóa sớm.
- **Cộng đồng** cho phép báo cáo tài khoản từ trang thành viên hoặc menu **…** trên bài viết. Chọn **Báo cáo tài khoản** từ bài viết để đính kèm bài đó. Gửi lại sẽ cập nhật báo cáo trước của cùng người gửi về cùng tài khoản.
- **Kiểm duyệt** nhóm các báo cáo theo tài khoản. Admin xem lý do và bài viết liên quan rồi chọn **Bỏ qua** hoặc **Khóa tài khoản**. Khi khóa, admin tự nhập lý do gửi cho thành viên. Các báo cáo tài khoản đã xử lý rời danh sách chờ. Báo cáo bài viết vẫn được xử lý riêng, có thể ẩn, khôi phục, xóa bài hoặc khóa tác giả.
- Trong **Kho bài tập**, mở một bài, xem ảnh, chỉnh kỹ thuật hoặc tải ảnh riêng. Áp dụng vào bản nháp rồi lưu cấu hình. Ảnh tham khảo cần kết nối Internet.
- Trong **Hệ thống**, chỉnh quy tắc, chạy mô phỏng trên tài khoản mẫu, theo dõi Telegram và quản lý danh mục. Bản nháp cấu hình được giữ khi cập nhật tài khoản.

## Tác vụ nền

`backend/src/fitness/jobs.js` chạy node-cron mỗi phút và gọi `backend/src/fitness/engine.js`. Một nhịp kiểm tra chung giúp chạy bù sau khi bật lại máy. Phải để Node hoạt động để xử lý đúng giờ.

| Mốc UTC+7 | Quy tắc |
|---|---|
| 05:00 | Nếu sắp bơi, kiểm tra OpenWeather hoặc Open-Meteo theo thành phố. Mưa, giông, mưa phùn hoặc dưới ngưỡng mặc định 19°C thì đổi với buổi sức mạnh tiếp theo. Nếu không có khóa OpenWeather sẽ dùng Open-Meteo. |
| Trước 30 phút | Ghi thông báo vào tài khoản và gửi Telegram nếu đã cấu hình. Điện thoại cũng đặt thông báo cục bộ cho các buổi trong 14 ngày. |
| 23:00 | Dời buổi chưa ghi đến ngày kế tiếp, đẩy chuỗi đến ngày nghỉ. Tài khoản tạo sau 23 giờ được dùng buổi đầu đến hết ngày. |
| Chủ nhật 23:00 | Xét dữ liệu từ thứ Hai. Nếu đủ tất cả hiệp, đủ số lần và mọi RPE ≤ 7, đề xuất thêm 1 kg trong giới hạn đã nhập hoặc 2 lần với bài không tạ. RPE ≥ 9 giảm 1 kg hoặc 2 lần. Trường hợp khác giữ mức. |

Đây là quy tắc minh họa cho đồ án. Người tập có thể sửa chỉ số thực tế. RPE là mức gắng sức tự đánh giá từ 1 đến 10. Khi lịch thay đổi, ứng dụng tải lại lúc mở, khi trở về từ nền, định kỳ khi đang dùng hoặc khi kéo xuống. Bản nháp hiệp chỉ giữ trong bộ nhớ. Nếu đóng ứng dụng hoặc thay đổi buổi đang tập, bản nháp có thể mất.

Đặt biến tùy chọn trong `backend/.env` nếu chạy local hoặc `.env.docker` nếu dùng Docker, rồi khởi động lại API. `WEATHER_KEY` bật OpenWeather, `WEATHER_DEMO=rain` mô phỏng mưa và `BOT_TOKEN` dùng cho Telegram. Để nhận lời nhắc qua Telegram, chọn **Liên kết Telegram** trong hồ sơ rồi nhấn **Start** trong bot.

## API

Các đường dẫn sau sử dụng JSON. API cá nhân dùng Authorization dạng Bearer kèm JWT trả về khi đăng nhập hoặc đăng ký. Quản trị dùng Bearer kèm ADMIN_KEY riêng.

| Phương thức | Đường dẫn | Mục đích |
|---|---|---|
| GET | /health | Kiểm tra kết nối và giờ |
| GET | /api/catalog, /api/challenge | Kho công khai và phép tính đăng ký |
| POST | /api/register, /api/login | Tài khoản, cấp JWT |
| GET | /api/me | Hồ sơ, 66 ngày, nhật ký và thông báo |
| POST | /api/avatar | Gửi trường `image` chứa ảnh JPEG, PNG hoặc WebP mã hóa Base64 (tối đa 6 MB trước mã hóa). Gửi `{"image":null}` để gỡ ảnh. |
| GET | /api/avatars/{userId}/{avatarId} | Tải ảnh đại diện hiện tại dạng JPEG 320 × 320 cho thành viên đã đăng nhập |
| GET | /api/community/feed | Đọc bảng tin |
| POST | /api/community/posts | Đăng bài |
| GET, POST | /api/community/posts/{id}/comments | Đọc hoặc gửi bình luận |
| POST | /api/community/push | Đăng ký hoặc gỡ token nhận thông báo tin nhắn |
| GET | /api/community/inbox | Số tin nhắn và thông báo chưa đọc |
| GET | /api/community/messages | Các cuộc trò chuyện và tin gần nhất |
| GET, POST | /api/community/messages/{id} | Đọc lịch sử hoặc gửi tin văn bản cho thành viên |
| POST | /api/community/messages/{id}/read | Xác nhận đã đọc đến tin có mã `through` |
| GET | /api/community/notifications | Thông báo tương tác của tài khoản |
| POST | /api/community/notifications/read | Đọc một thông báo theo `id` hoặc tất cả với `all: true` |
| PUT | /api/profile | Lưu chỉ số và khai báo dụng cụ |
| POST | /api/skip, /api/workout-logs | Dời ngày, lưu buổi hiện tại |
| GET, PUT | /admin/api | Xem và cấu hình hệ thống |
| POST | /api/community/members/{id}/report | Gửi `reason` tối đa 240 ký tự và `postId` nếu có |
| GET | /admin/api/community/reports?page=0 | Xem báo cáo tài khoản chờ xử lý |
| POST | /admin/api/community/reports/{id}/dismiss | Gửi `latest` của nhóm báo cáo đã xem để bỏ qua |
| POST | /admin/api/{id}/block | Khóa bằng `{"blocked":true,"reason":"Lý do khóa","durationMinutes":1440}`. Dùng `null` cho thời hạn thủ công. Mở khóa bằng `{"blocked":false}` |
| GET | /api/weather | Thời tiết theo hồ sơ |
| POST | /api/password | Đổi mật khẩu bằng current và next |
| GET | /api/images/:id | Ảnh JPEG nếu đã tải lên |
| POST | /admin/api/simulate | kind nhận rain, shift, progress hoặc remind |
