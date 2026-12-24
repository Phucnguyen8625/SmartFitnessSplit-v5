# Triển khai Smart Fitness Split V5 sau khi hoàn thiện

## Mô hình

Một tiến trình Node.js trên server xử lý REST API, WebSocket, cron, Telegram và
trang Admin. MySQL lưu hồ sơ/lịch tập và metadata cộng đồng. Tệp ảnh/video nằm
trên ổ đĩa bền vững. Ứng dụng Expo kết nối qua HTTPS/WSS.

## Chuẩn bị server

- Node.js 24, MySQL 8.4, một tên miền và TLS HTTPS hợp lệ.
- Không chạy nhiều API worker cùng lúc vì lịch tập còn dùng bộ nhớ đệm một tiến trình.
- Tạo user MySQL riêng, cấp quyền cần thiết trong đúng schema smart_fitness.
  MySQL chỉ nhận kết nối từ API, không mở cổng 3306 ra Internet.
- Dừng bản local, xuất cả schema smart_fitness từ Workbench (bảng và view), lưu
  cùng bản sao backend/community-media. Import vào schema server đã chuẩn bị.
  Nếu view có DEFINER không tồn tại, cấu hình lại với tài khoản phù hợp.
  Không dùng công cụ chuyển SQLite V2 cho dữ liệu cộng đồng V5.
- Cài thư viện bằng npm ci trong backend. Không upload node_modules, .env hoặc
  .mysql.json từ máy cá nhân lên GitHub. Tạo backend/.env riêng trên server.

Ví dụ cấu hình (thay bằng giá trị của server, không sử dụng mẫu làm khóa):

```dotenv
PORT=3000
JWT_SECRET=REPLACE_WITH_RANDOM_SECRET
ADMIN_KEY=REPLACE_WITH_RANDOM_ADMIN_KEY
MYSQL_URL=mysql://fitness:URL_ENCODED_PASSWORD@127.0.0.1:3306/smart_fitness
COMMUNITY_MEDIA_DIR=/srv/smartfitness/media
COMMUNITY_MAX_BYTES=5368709120
BOT_TOKEN=REPLACE_WITH_BOT_TOKEN
# TRUST_PROXY_HOPS=1
```

Dùng khóa mới mạnh. Với MySQL có TLS hoặc RSA public key tin cậy, cấu hình
mysql2 phù hợp môi trường. Không bật cho phép nhận khóa công khai tùy ý qua mạng.
Di chuyển tệp .bin media vào thư mục COMMUNITY_MEDIA_DIR. Thư mục phải được
Node.js đọc và ghi. Không phục vụ thư mục này như thư mục static công khai.

## HTTPS và WebSocket

Đặt reverse proxy HTTPS trước API. Chỉ proxy được phép truy cập cổng API nội bộ.
Ví dụ đoạn location trong Nginx (cấu hình chứng chỉ và tên miền riêng):

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_set_header X-Forwarded-For $remote_addr;
    client_max_body_size 45m;
    proxy_read_timeout 180s;
    proxy_send_timeout 180s;
}
location = /community-live {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_read_timeout 90s;
}
```

Nếu có đúng một reverse proxy tin cậy, API không được truy cập trực tiếp từ
bên ngoài thì bật TRUST_PROXY_HOPS=1 để giới hạn tốc độ theo IP đúng. Giới hạn
truy cập /admin và /admin/api cho người quản trị (VPN, mạng riêng hoặc allowlist).
Không ghi JWT, mật khẩu, query ticket media vào access log.

Chạy backend bằng trình quản lý dịch vụ, tự khởi động lại sau reboot. Cron và
Telegram hoạt động khi dịch vụ Node chạy; chỉ giữ một bot polling đang chạy.

## Mobile

Trong mobile/.env.local đặt:

```dotenv
EXPO_PUBLIC_API_URL=https://api.tenmien-cua-ban.example
```

Khởi động lại Expo/Metro để đọc cấu hình. Khi phát hành độc lập, build app
Android/iOS với cấu hình API HTTPS, ký ứng dụng và phân phối theo phương thức
phù hợp. Máy chủ chạy không đồng nghĩa với việc app đã có trên App Store.

## Trước khi công khai

Kiểm tra HTTPS/WSS, phân quyền, chống spam, quota, upload nhiều người, tốc độ
phát video, sao lưu/khôi phục dữ liệu, đăng ký và xóa tài khoản, quyền riêng tư
và quy trình kiểm duyệt. Hiện có report/ẩn/xóa bài và kiểm tra chữ ký đầu tệp;
chưa quét mã độc, tự động phát hiện nội dung vi phạm, chuyển mã video, object
storage/CDN, HA hay kiểm thử tải ở quy mô sản xuất. Không coi bản đồ án là
dịch vụ mạng xã hội production đã đầy đủ an toàn. Khi nhiều video, triển khai
object storage riêng tư, signed URLs và chuyển mã/thumbnails qua hàng đợi.

Sao lưu MySQL và media cùng thời điểm. Kiểm tra thử khôi phục vào schema và
thư mục riêng. Tránh dùng chung thư mục media với database khác.
