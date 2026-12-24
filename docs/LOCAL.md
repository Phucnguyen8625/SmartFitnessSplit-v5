# Smart Fitness Split V5 · Chạy local và tra cứu API

**Chế độ mặc định** dùng MySQL và API trong Docker, Expo trong terminal. Xem [DOCKER.md](DOCKER.md). Hướng dẫn dưới đây chỉ áp dụng khi bạn muốn chạy cả API trên Windows. Dừng nhóm `smartfitness-v5` và Expo trước để giải phóng cổng 3000 và 8081.

**Đã dùng bản cũ?** Đọc BAT-DAU.txt trước khi chạy lần đầu để chép tài khoản. Tệp này cũng hướng dẫn cấu hình MySQL, Telegram và OpenWeather.

Ứng dụng React Native, Expo SDK 58 và API Express cho học phần Ngôn ngữ kịch bản. Giao diện tiếng Việt, giờ Việt Nam (UTC+7). Máy tính chạy API và Metro, điện thoại mở ứng dụng bằng Expo Go. Đây là mã nguồn cho đồ án chạy trên mạng nội bộ.

## Cộng đồng V5

App thêm tab Cộng đồng. Thành viên đăng văn bản kèm một ảnh hoặc video, thích, bình luận, trả lời bình luận theo luồng, xem bài theo tác giả, theo dõi và báo cáo bài. Bảng tin có phân trang, lọc theo người theo dõi, tự làm mới khi nhận sự kiện WebSocket từ Node.js. Tải lại định kỳ 12 giây là dự phòng. Mở Admin V4 (giao diện động) → Cộng đồng để xem báo cáo, xem media, ẩn/khôi phục/xóa bài. Mọi bài hiển thị cho thành viên đăng nhập; người dùng tự xóa được bài và bình luận của mình.

Mỗi phiên đăng nhập dùng chung một kết nối WebSocket cho bảng tin, tin nhắn và thông báo. Tin nhắn văn bản tối đa 2.000 ký tự. Máy chủ chỉ gửi tín hiệu tin nhắn cho hai người tham gia. Ứng dụng tải nội dung qua API có xác thực. Khi app đang mở, hộp thư kiểm tra thêm mỗi 15 giây và đồng bộ lại khi quay về ứng dụng. Thông báo cộng đồng phát sinh từ lượt thích, bình luận, trả lời và theo dõi mới. Không có thông báo cho hành động của chính mình.

Dữ liệu được thêm vào 8 bảng `community_*` với khóa ngoại tới `users`, gồm cả `community_messages` và `community_notifications`. Ảnh/video chỉ lưu metadata trong MySQL, tệp nằm ở backend/community-media hoặc COMMUNITY_MEDIA_DIR. JWT xác thực API và WebSocket. Media sử dụng ticket chỉ dành cho tệp, cấp cho người đang đăng nhập, hết hạn sau 2 giờ; ticket không thay thế JWT API. Hệ thống kiểm tra quyền, loại header, giới hạn kích thước và dung lượng, hỗ trợ đọc một phần video qua HTTP Range. Chỉ chấp nhận JPEG/PNG/WebP và MP4/MOV; khuyến nghị MP4 H.264 để tương thích nhiều máy. Giới hạn 8 MB ảnh, 40 MB video, 300 bài và 500 MB media mỗi người, 5 GiB toàn máy chủ. Chưa có nhiều ảnh một bài, transcoding, quét virus hay kiểm duyệt nội dung tự động. API có giới hạn tốc độ ghi; trước khi mở Internet cần hardening và kiểm tra thêm.

Đọc BAT-DAU.txt để nâng cấp từ V3 + Admin V4. Đọc DEPLOY.md để lên kế hoạch triển khai sau này. Giữ bản sao database cùng thư mục media. Wizard chuyển SQLite cũ sang MySQL chỉ dùng cho dữ liệu lịch tập trước khi có bài cộng đồng.

## 1. Chạy trên Windows

1. Cài Node.js 24 LTS từ https://nodejs.org/ (có npm). Cài Expo Go tương thích SDK 58 từ https://expo.dev/go trên điện thoại. Đăng nhập Expo nếu được yêu cầu.
2. Giải nén toàn bộ thư mục vào đường dẫn ngắn như D:\SmartFitnessSplit. Cho laptop và điện thoại dùng cùng Wi-Fi riêng. Lần đầu cần Internet tải thư viện.
3. Nhấp đúp CHAY-LOCAL.bat. Tệp gọi npm để cài thư viện lần đầu và chạy hai máy chủ. Nếu Windows hỏi quyền mạng cho Node.js, chọn mạng riêng đang sử dụng. Giữ cửa sổ này mở.
4. Android mở Scan QR Code trong Expo Go. iPhone dùng Camera quét QR, chọn mở bằng Expo Go. Cho phép kết nối mạng cục bộ và thông báo nếu muốn nhận nhắc lịch.
5. Chọn Tạo tài khoản mới, nhập tên tài khoản không dấu tối thiểu 3 ký tự, email, mật khẩu tối thiểu 6 ký tự và phép tính xác nhận. Dùng dữ liệu mẫu khi trình diễn. Không có tài khoản mặc định.
6. Lần sau chạy lại CHAY-LOCAL.bat. Nhấn Ctrl+C để dừng. Sau khi khởi động lại, giữ nguyên backend/.env để JWT đã cấp còn hiệu lực.

Có thể dùng CMD hoặc Terminal VS Code ở thư mục chứa CHAY-LOCAL.bat. Không cần cài Expo CLI toàn cục, XAMPP hoặc Android Studio.

```sh
npm run setup
npm run start:local
```

Nếu cài thư viện bị ngắt, chạy lại npm run setup. Lệnh này cài sạch theo hai tệp khóa phiên bản. Khi cần tách cửa sổ, sau lần npm run start:local đầu tiên hãy dừng rồi mở hai terminal chạy riêng npm --prefix backend start và npm --prefix mobile start.

## 2. Trình diễn trước lớp

- Chọn 4 buổi, Tạ đơn, Xà đơn, Hồ bơi. Bảy ngày tính từ lúc tạo lịch lần lượt là thân trên, bơi, nghỉ, thân dưới, nghỉ, bơi, nghỉ. Bỏ Hồ bơi để chuyển sang vòng thân trên và thân dưới. Để trống thiết bị để thử các bài không cần dụng cụ.
- Chạm ngày trong lịch, chọn Tuần sau để xem thêm 7 ngày. Chạm tên bài để mở hướng dẫn. Tìm “lung” trong Kho bài để thử tìm không dấu.
- Chọn Bắt đầu buổi tập, nhập kg, lần và RPE thực tế từng bài. Nhấn +1 hiệp để chạy thời gian nghỉ. Thử tạm dừng, đặt lại, chuyển qua tab Đồng hồ để bấm giờ tự do, rồi chọn Tiếp tục buổi tập. Chế độ bấm giờ mới thay thế bộ đếm hiện tại. Chuông và rung hoạt động khi ứng dụng đang mở, tùy cài đặt thiết bị.
- Khi đã ghi ít nhất một hiệp, chọn Lưu và kết thúc. Một ngày chỉ ghi một buổi. Các bài còn 0 hiệp được tính là chưa hoàn thành. Tiến độ hiển thị số hiệp 7 ngày, nhật ký, mét bơi và biến động cơ thể. Hồ sơ cho phép cập nhật cân nặng, giờ tập, dụng cụ và số ngày.
- Dùng tài khoản thử thứ hai để bấm Dời sang mai. Hệ thống giữ dấu buổi lỡ và đẩy từng buổi liên tiếp đến ngày nghỉ gần nhất. Mở chuông để xem lịch sử.
- Dùng tab Quy tắc & mô phỏng trong admin để thử mưa, dời lịch, tăng mức tập và nhắc lịch trên dữ liệu mẫu.
- Để trình diễn không cần chỉnh đồng hồ hay ghi vào cơ sở dữ liệu, chạy npm run demo ở terminal riêng. Kịch bản in lịch trước và sau khi dời, mưa 18°C và kết quả tăng từ 8 lên 9 kg. Chạy npm test để kiểm tra thuật toán và HTTP API.

## 3. Quản trị và lưu trữ

- **Thành viên:** tìm kiếm, lọc theo trạng thái, chỉnh thông tin tài khoản, khóa/mở khóa hoặc xóa. Admin không truy cập hoặc chỉnh lịch, nhật ký hay chỉ số riêng của thành viên.
- **Kiểm duyệt:** xem báo cáo, ẩn/khôi phục hoặc xóa bài vi phạm.
- **Kho bài tập:** xem ảnh thực tế, chỉnh kỹ thuật, tải ảnh riêng, áp dụng vào bản nháp và lưu cấu hình. Ảnh tham khảo tải qua Internet; nếu tải lỗi sẽ hiển thị thông báo thiếu ảnh.
- **Hệ thống:** chỉnh quy tắc, chạy mô phỏng trên tài khoản mẫu, theo dõi Telegram và quản lý danh mục. Bản nháp cấu hình được giữ khi cập nhật tài khoản.

Lần chạy npm run start:local đầu tiên tạo backend/.env với hai khóa ngẫu nhiên. Mở http://localhost:3000/admin trên laptop, sao chép giá trị sau ADMIN_KEY= vào ô quản trị. Chỉ chia sẻ mã nguồn đã loại .env và dữ liệu. Giao diện cho phép chỉnh kho bài, thiết bị, nhóm cơ, bản tin, mẫu lịch và quy tắc, chỉnh tên đăng nhập/họ tên/email, khóa hoặc xóa tài khoản. Thành viên mới đăng ký qua ứng dụng. Tải lại sau khi thay đổi. Trong Kho bài tập, mở tên bài để xem ảnh tham khảo cùng nguồn với mobile; chọn ảnh JPEG, PNG hoặc WebP nếu muốn thay riêng dưới 12 MB rồi lưu cấu hình. Ảnh được thu nhỏ thành JPEG và hiển thị công khai trong kho bài. Chỉ dùng ảnh bạn được phép chia sẻ.

Khi chưa cấu hình MySQL, API local dùng SQLite ở `backend/fitness.db`. Sau khi cài thư viện, dùng `scripts/CHUYEN-MYSQL.bat` để chuyển sang schema mới trên MySQL Server 8 trước khi đăng bài cộng đồng. Sáu view SQL trong `backend/sql/views.sql` cho phép tra cứu dạng bảng trong Workbench. V3 đọc 17 bảng trong `backend/sql/relational.sql`. Hai bảng accounts và settings giữ bản sao tương thích cho các view và công cụ chuyển dữ liệu. Chỉ chỉnh dữ liệu qua API. Chạy một tiến trình API vì có bộ nhớ đệm. Giữ kín .env, .mysql.json và dữ liệu sao lưu.

## 4. Kịch bản nền

`backend/src/fitness/jobs.js` chạy node-cron mỗi phút và gọi `backend/src/fitness/engine.js`. Một nhịp kiểm tra chung giúp chạy bù sau khi bật lại máy. Phải để Node hoạt động để xử lý đúng giờ.

| Mốc UTC+7 | Quy tắc |
|---|---|
| 05:00 | Nếu sắp bơi, kiểm tra OpenWeather hoặc Open-Meteo theo thành phố. Mưa, giông, mưa phùn hoặc dưới ngưỡng mặc định 19°C thì đổi với buổi sức mạnh tiếp theo. Nếu không có khóa OpenWeather sẽ dùng Open-Meteo. |
| Trước 30 phút | Ghi thông báo vào tài khoản và gửi Telegram nếu đã cấu hình. Điện thoại cũng đặt thông báo cục bộ cho các buổi trong 14 ngày. |
| 23:00 | Dời buổi chưa ghi đến ngày kế tiếp, đẩy chuỗi đến ngày nghỉ. Tài khoản tạo sau 23 giờ được dùng buổi đầu đến hết ngày. |
| Chủ nhật 23:00 | Xét dữ liệu từ thứ Hai. Nếu đủ tất cả hiệp, đủ số lần và mọi RPE ≤ 7, đề xuất thêm 1 kg trong giới hạn đã nhập hoặc 2 lần với bài không tạ. RPE ≥ 9 giảm 1 kg hoặc 2 lần. Trường hợp khác giữ mức. |

Đây là quy tắc minh họa cho đồ án. Người tập có thể sửa chỉ số thực tế. RPE là mức gắng sức tự đánh giá từ 1 đến 10. Khi lịch thay đổi, ứng dụng tải lại lúc mở, khi trở về từ nền, định kỳ khi đang dùng hoặc khi kéo xuống. Bản nháp hiệp chỉ giữ trong bộ nhớ. Nếu đóng ứng dụng hoặc thay đổi buổi đang tập, bản nháp có thể mất.

Để bật dịch vụ ngoài, đặt các biến sau trong backend/.env và chạy lại. Không đưa khóa vào mobile.

- WEATHER_KEY là API key OpenWeather Current Weather. Dùng tên thành phố như Hanoi hoặc Da Nang. Dùng WEATHER_DEMO=rain để giả lập tại thời điểm kiểm tra, bỏ biến này khi dùng thời tiết thật.
- BOT_TOKEN là token bot Telegram. Mở Hồ sơ và chọn Liên kết Telegram để mở bot, nhấn Start, đợi 10 giây và tải lại. Có thể nhận cả Telegram và nhắc cục bộ.
- Nhắc cục bộ không cần bot. Nếu ứng dụng đang đóng khi máy chủ đổi lịch, lời nhắc cũ chỉ được thay sau lần đồng bộ tiếp theo. Mở lại ứng dụng để cập nhật. Ứng dụng không sử dụng push từ xa của Expo. Hệ điều hành có thể trì hoãn thông báo.

## 5. Tra cứu mã nguồn và API

| Tệp | Nội dung |
|---|---|
| mobile/src/App.js, mobile/src/components/ui.js | Đăng nhập, đăng ký, thanh điều hướng, hồ sơ |
| mobile/src/screens/Workouts.js, mobile/src/components/Timer.js | Lịch, kho bài, thực hành, đồng hồ, thống kê |
| mobile/src/screens/Community.js | Bảng tin, bình luận và phản hồi |
| mobile/src/services/api.js | Địa chỉ API theo Metro, nhắc cục bộ |
| backend/server.js, backend/src/database/store.js | Express, JWT, kiểm tra dữ liệu, SQLite/MySQL |
| backend/src/fitness/ | Sinh lịch, dời, thời tiết, RPE, Telegram |
| backend/src/community/ | Bài viết, media và WebSocket |
| backend/admin/index.html | Trang quản trị |
| backend/tests/, backend/scripts/demo.js | Kiểm thử và mô phỏng |

Các đường dẫn sau sử dụng JSON. API cá nhân dùng Authorization dạng Bearer kèm JWT trả về khi đăng nhập hoặc đăng ký. Quản trị dùng Bearer kèm ADMIN_KEY riêng.

| Phương thức | Đường dẫn | Mục đích |
|---|---|---|
| GET | /health | Kiểm tra kết nối và giờ |
| GET | /api/catalog, /api/challenge | Kho công khai và phép tính đăng ký |
| POST | /api/register, /api/login | Tài khoản, cấp JWT |
| GET | /api/me | Hồ sơ, 66 ngày, nhật ký và thông báo |
| GET | /api/community/inbox | Số tin nhắn và thông báo chưa đọc |
| GET | /api/community/messages | Các cuộc trò chuyện và tin gần nhất |
| GET, POST | /api/community/messages/{id} | Đọc lịch sử hoặc gửi tin văn bản cho thành viên |
| POST | /api/community/messages/{id}/read | Xác nhận đã đọc đến tin có mã `through` |
| GET | /api/community/notifications | Thông báo tương tác của tài khoản |
| POST | /api/community/notifications/read | Đọc một thông báo theo `id` hoặc tất cả với `all: true` |
| PUT | /api/profile | Lưu chỉ số và khai báo dụng cụ |
| POST | /api/skip, /api/workout-logs | Dời ngày, lưu buổi hiện tại |
| GET, PUT | /admin/api | Xem và cấu hình hệ thống |
| POST | /admin/api/{id}/{action} | account (tên đăng nhập, họ tên, email), block, delete |

## 6. Khắc phục kết nối

- Mở http://localhost:3000/health trên laptop. Nếu không thấy ok, xem lỗi cửa sổ API. Nếu cổng 3000 đang có dịch vụ khác, đặt PORT=3100 trong backend/.env và sửa URL ứng dụng theo cổng đó.
- Gõ ipconfig trong CMD, tìm IPv4 của Wi-Fi. Ví dụ IP laptop là 192.168.1.20, mở http://192.168.1.20:3000/health từ trình duyệt điện thoại. Không dùng localhost trên điện thoại. Kiểm tra hai thiết bị có thể liên lạc, mạng khách có thể cách ly thiết bị. Chỉ cho phép Node.js trên mạng riêng của nhóm.
- Nếu điện thoại mở được health nhưng ứng dụng chọn sai địa chỉ, tạo mobile/.env với một dòng EXPO_PUBLIC_API_URL=http://192.168.1.20:3000 thay bằng IP thực rồi khởi động lại. Khi quét QR không được, kiểm tra Wi-Fi và cổng Metro 8081.
- Khi báo sai SDK, kiểm tra phiên bản Expo Go hỗ trợ SDK 58. Khi không có chuông, kiểm tra quyền thông báo, chế độ im lặng, âm lượng và thử khi ứng dụng ở phía trước.


## 7. Chức năng V3

- Lịch tập có nút Lịch tháng. Chọn ngày rồi mở lịch của ngày đó để xem chi tiết. Chạm thời tiết để tải lại. API lưu kết quả thành công 15 phút mỗi thành phố. Đây là thời tiết tại lúc tra cứu.
- Tiến độ có biểu đồ cân nặng, mức tạ, mét bơi và phút bơi. Chạm từng cột để đọc giá trị. Nút Sáng/Tối lưu lựa chọn trên điện thoại. Đổi mật khẩu trong Hồ sơ sẽ hết hiệu lực các phiên cũ.
- Quản trị thống kê tài khoản, trạng thái khóa, kho bài tập và dịch vụ. Lịch và nhật ký cá nhân chỉ xem trong mobile.
- Tab Kịch bản chạy riêng từng tình huống trên tài khoản mẫu với cấu hình đã lưu. Tab Telegram ghi nhận từng lần thử từ V3. Mô phỏng dùng dịch vụ giả lập để tránh gửi thật.

| API bổ sung | Chức năng |
|---|---|
| GET /api/weather | Thời tiết theo hồ sơ |
| POST /api/password | Đổi mật khẩu bằng current và next |
| GET /api/images/:id | Ảnh JPEG nếu đã tải lên |
| POST /admin/api/simulate | kind nhận rain, shift, progress hoặc remind |

Ứng dụng phục vụ đồ án, dùng HTTP trong mạng riêng. Các hình kỹ thuật mặc định minh họa hai tư thế cho 16 bài. API lưu trạng thái tự động hóa phụ ở users.automation_state. Bảng weather_logs ghi kết quả kiểm tra tự động cho lịch bơi. Tra cứu thời tiết thủ công độc lập với tác vụ này.
