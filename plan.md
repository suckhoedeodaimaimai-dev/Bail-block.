# Bell Clock — Kế hoạch triển khai

## Mục tiêu và hành vi
Ứng dụng Android độc lập, ngoại tuyến, báo đúng đầu mỗi giờ theo đồng hồ hệ thống địa phương của điện thoại; không duy trì đồng hồ tự chạy để tính giờ. Dùng `AlarmManager` và quyền báo thức chính xác của Android; đặt một báo thức kế tiếp, tự tính lại sau khi xử lý, khởi động lại máy, đổi giờ hệ thống, đổi múi giờ và cập nhật ứng dụng. Khi người dùng chưa cấp quyền báo thức chính xác, ứng dụng giải thích trạng thái và cho mở cài đặt quyền; không tuyên bố bảo đảm chính xác khi quyền bị từ chối.

Tại thời điểm chuông, lấy giờ địa phương mới nhất từ Android. Số lần gõ = giờ 12 tiếng (1–12, với nửa đêm và trưa đều là 12); khoảng cách giữa các tiếng cố định để đếm rõ ràng. Sau tiếng cuối, đọc câu giờ tiếng Anh (“It is five o’clock.”, v.v.). Thêm lời chào theo yêu cầu: 06:00 “Good morning”, 13:00 “Good afternoon”, nửa đêm 00:00 “Good night”. Nửa trưa 12:00 đọc “It is twelve o’clock.” và không đọc “Good night”. Ưu tiên thứ tự câu: lời chào đặc biệt trước, câu đọc giờ sau, và cả hai sau khi kết thúc đủ tiếng chuông.

Cung cấp các chuông gốc ngoại tuyến để nghe thử và chọn: chuông đồng hồ cổ điển trầm, chuông đồng thau sáng, chuông gõ gỗ/kim loại nhẹ và chuông ngân êm. Mỗi tiếng chuông là đúng một tiếng gõ, kể cả khi phát báo thức. Lưu lựa chọn và bật/tắt bằng AsyncStorage/SharedPreferences. Khi đang bật, Android service phát trọn chuỗi tiếng chuông rồi TTS tiếng Anh; thông báo trạng thái có thể hiện khi chuỗi đang phát.

## Thiết kế và trợ năng
Ba hướng thẩm mỹ được cân nhắc: (1) bảng điều khiển đồng hồ cổ điển với mặt số chữ lớn, tương phản cao — 0.06; (2) hộp nhạc tối giản, sắc độ nhẹ — 0.04; (3) màn hình kỹ thuật số nhiều chi tiết, neon — 0.03. Chọn hướng 1: giao diện là “bảng điều khiển đồng hồ cổ”, gọn, dễ định vị và không lệ thuộc màu sắc.

- **Nguyên tắc cốt lõi:** chữ rất lớn; tương phản WCAG cao; một thao tác chính mỗi cụm; nhãn và trạng thái đọc được; mọi điều khiển dùng được với TalkBack; ngoại tuyến từ lần chạy đầu.
- **Màu sắc:** nền xanh than gần đen, chữ trắng ấm, điểm nhấn vàng hổ phách; trạng thái bật/tắt được viết rõ bằng chữ và biểu tượng, không mã hóa chỉ bằng màu.
- **Bố cục:** dọc một cột, giờ hiện tại nổi bật phía trên; công tắc báo giờ lớn; dưới đó là bốn lựa chọn chuông dạng hàng rộng, có nút nghe thử riêng; trạng thái quyền chính xác và hướng dẫn đặt quyền ở vùng dễ thấy.
- **Dấu ấn:** mặt đồng hồ chữ số lớn; vòng/đường nhấn hổ phách; hàng chọn chuông có mô tả nhịp “một tiếng” và trạng thái “Đang chọn”.
- **Tương tác:** vùng bấm tối thiểu 48dp, nhãn trợ năng rõ ràng (ví dụ “Bật chuông báo mỗi giờ”); TalkBack thông báo lựa chọn, trạng thái quyền, và giờ kế tiếp; không tự chuyển màn hình.
- **Chuyển động:** tối thiểu, không chớp nháy; tôn trọng Reduce Motion; không dùng animation để truyền thông tin duy nhất.
- **Chữ:** hệ thống sans-serif Android, chữ số giờ lớn 64–80sp, tiêu đề 28–32sp, điều khiển 20–24sp, mô tả tối thiểu 18sp, hỗ trợ Dynamic Type/font phóng to.
- **Bản sắc:** “Tiếng chuông đúng giờ, dễ nghe và dễ dùng cho mọi người”; tính cách: trầm tĩnh, rõ ràng, đáng tin. Giọng điệu: ngắn, trực tiếp; ví dụ “Đang bật — chuông tiếp theo lúc 5:00 PM.” và “Cho phép báo thức chính xác để chuông đúng giờ.” Wordmark là biểu tượng chuông cổ nét đơn cạnh chữ Bell Clock; màu thương hiệu vàng hổ phách.

## Cách triển khai và ranh giới kỹ thuật
Ứng dụng React Native/Expo Router/TypeScript theo template cố định. Giao diện và chọn chuông trong `app/(tabs)/index.tsx`; mô-đun JS ở `lib/` quản lý thời gian hệ thống, trạng thái, lựa chọn âm thanh và giao tiếp với native bridge. Tệp âm thanh WAV ngoại tuyến nằm trong `assets/sounds/`. Plugin Expo config trong `plugins/` thêm Android Kotlin bridge, `BroadcastReceiver`, `AlarmManager`, `Service` phát chuông/TTS, quyền `SCHEDULE_EXACT_ALARM`, `RECEIVE_BOOT_COMPLETED`, `FOREGROUND_SERVICE` phù hợp SDK, và xử lý `BOOT_COMPLETED`, `TIME_SET`, `TIMEZONE_CHANGED`, `MY_PACKAGE_REPLACED`. Mã Kotlin trong `modules/` hoặc được thêm theo config plugin vào Android project khi prebuild. Lớp bridge cho phép kiểm tra/cấp quyền chính xác, bật/tắt lịch, đổi kiểu chuông, phát thử và kiểm tra trạng thái. Mỗi lần receiver kích hoạt sẽ lấy giờ hiện tại, phát đúng số tiếng tương ứng, rồi lập lịch đầu giờ kế tiếp.

Không cần đăng nhập, backend, mạng hay cơ sở dữ liệu; chức năng cốt lõi lưu trên máy và chạy offline. Expo starter có sẵn `expo-audio`; phần báo nền dùng native Android để bảo đảm service hoạt động khi UI đóng. Không hứa chạy nếu người dùng tắt quyền, ép dừng ứng dụng, hạn chế pin của hãng, hoặc cài Android không cho báo thức chính xác. Ngôn ngữ TTS được yêu cầu là English (US); Android có thể cần voice data tiếng Anh đã cài đặt.

## Cấu trúc chính
- `app/(tabs)/index.tsx`: màn hình đồng hồ, công tắc, chọn/nghe thử chuông, hướng dẫn quyền.
- `app/(tabs)/_layout.tsx`: định tuyến và tiêu đề màn hình trợ năng.
- `lib/clock.ts`: chuyển giờ sang 12 tiếng, câu giờ tiếng Anh, lời chào; thuần hàm dễ kiểm thử.
- `lib/alarm.ts`: lớp trừu tượng cho bridge Android, state và xử lý thiếu quyền; không phụ thuộc mạng.
- `plugins/withBellClockAndroid.ts`: config plugin cấp quyền/tệp native cho prebuild.
- `modules/bell-clock/android/src/main/java/...`: bridge, receiver, service, lịch giờ chính xác, phát âm thanh/TTS.
- `assets/sounds/`: bốn âm chuông gốc ngắn, ngoại tuyến, mỗi một tệp tương ứng một tiếng gõ.
- `tests/`: kiểm thử logic chuyển giờ, đúng 1–12 tiếng và lời chào đặc biệt.

## Phụ thuộc và build
Giữ nguyên phiên bản Expo/React Native cài trong starter; ưu tiên module Android cục bộ/config plugin thay vì phụ thuộc mạng lúc chạy. Android SDK 24+ theo app config. Bản APK phải tạo bằng quy trình build Android của dự án; chỉ cung cấp liên kết APK sau khi artifact build thật sự có sẵn. Kiểm tra TypeScript/lint/unit tests và xác minh cấu hình prebuild native; thiết bị thật cần kiểm tra cấp quyền, chuông nền, TalkBack, TTS và hành vi sau reboot/đổi giờ.
