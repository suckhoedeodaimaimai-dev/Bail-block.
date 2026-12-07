# Bell Clock — đồng hồ chuông 12 giờ

Bell Clock là ứng dụng Android một màn hình, tương phản cao với nhãn TalkBack. Ứng dụng lấy giờ địa phương trực tiếp từ Android, đặt báo thức chính xác vào đầu giờ nằm trong khung giờ đã chọn, gõ 1–12 tiếng theo giờ 12 tiếng rồi đọc giờ bằng ngôn ngữ người dùng chọn.

## Giọng đọc tiếng Anh và tiếng Việt riêng, ngoại tuyến

Ứng dụng không dùng Android Text-to-Speech. Người dùng chọn bằng radio có nhãn và trạng thái TalkBack giữa tiếng Anh — giọng nam Charon, đọc A.M./P.M. — và tiếng Việt — giọng nữ Sulafat. Lựa chọn được lưu trong cài đặt Android.

Với tiếng Anh, APK đóng gói 12 bản ghi đọc giờ, ba lời chào và hai bản ghi riêng “A M”/“P M”. Sau tiếng chuông cuối cùng, ứng dụng phát lời chào phù hợp (6:00, 13:00 và 00:00), câu đọc giờ và chữ cái A.M./P.M. tương ứng với giờ địa phương. Hai clip A.M./P.M. dùng cùng tên giọng Charon như bộ ghi âm hiện có; sắc thái có thể khác nhẹ giữa các lần tạo.

Với tiếng Việt, APK đóng gói 24 bản ghi theo giờ 00–23 bằng giọng nữ Sulafat (`vi-VN`), nêu rõ buổi sáng, buổi trưa, buổi chiều, buổi tối hoặc buổi đêm; có lời chào buổi sáng lúc 06:00, buổi trưa lúc 12:00, buổi chiều lúc 13:00 và lời chúc ngủ ngon lúc nửa đêm. Nút nghe thử phát mẫu ngoại tuyến có lời chào sáng, trưa và chiều. Tất cả WAV đọc giờ được chép vào tài nguyên Android khi prebuild; phát tiếng không cần Internet hoặc gói voice trên điện thoại.

## Chuông và ghi công

Có năm lựa chọn chuông, gồm tiếng gõ Big Ben kiểu chuông giờ. Âm Big Ben trong ứng dụng là một tiếng gõ trích từ bản tái hiện, không phải bản thu được xác nhận tại tháp Elizabeth. Nguồn “12 Noon Hour Bell Strike” của theblockofsound235 trên Freesound được cấp phép CC BY 4.0. Ứng dụng ghi công và nêu liên kết nguồn/giấy phép; chi tiết cùng mô tả biến đổi tệp ở [assets/sounds/ATTRIBUTION.md](assets/sounds/ATTRIBUTION.md).

## Khung giờ và kênh âm thanh

Giờ bắt đầu và giờ kết thúc được chọn riêng bằng các nút dạng radio có nhãn và trạng thái cho TalkBack. Hai đầu khung giờ đều được tính; nếu giờ kết thúc sớm hơn giờ bắt đầu, khung giờ đi qua nửa đêm. Chọn cùng một giờ ở hai đầu để chỉ báo tại giờ đó. Có thể chọn kênh đa phương tiện, nhạc chuông hoặc báo thức; lựa chọn áp dụng cho cả chuông lẫn lời đọc và được lưu trong cài đặt Android.

## Cài đặt và quyền Android

- Trên Android 12 trở lên, cấp quyền **Cho phép đặt báo thức và lời nhắc / Alarms & reminders** để báo đúng giờ. Nút trong ứng dụng mở trang cài đặt quyền khi cần.
- Trên Android 13 trở lên, cho phép thông báo để thấy trạng thái phát chuông trong nền.
- Nếu điện thoại có chế độ tiết kiệm pin hoặc hạn chế ứng dụng nền, hãy cho phép Bell Clock chạy nền và bỏ giới hạn pin. Chính sách của từng hãng có thể ảnh hưởng báo thức nền.
- Chuông mẫu trong ứng dụng chỉ phát thử một tiếng; khi báo giờ, ứng dụng phát đủ số tiếng theo giờ. Mẫu Big Ben phát hết tiếng ngân trước khi tự dừng.

## Kiểm tra mã nguồn

```bash
pnpm install --frozen-lockfile
pnpm check
pnpm lint
pnpm test
pnpm exec expo prebuild --platform android --no-install
```

`pnpm test` kiểm tra quy tắc 12 tiếng, câu đọc giờ A.M./P.M., các mốc lời chào tiếng Anh và tiếng Việt, cửa sổ giờ ban ngày/qua nửa đêm và giờ đủ điều kiện tiếp theo. Plugin `plugins/withBellClockAndroid.ts` đăng ký receiver/service Android và chép năm tiếng chuông cùng 41 WAV lời đọc/giọng chào/A.M./P.M./tiếng Việt vào Android raw resources khi prebuild. Hai bản nghe thử được đóng gói trong bundle ứng dụng.

## APK Android ARM64 (debug)

Workflow [Bell Clock Android ARM64 debug APK](https://github.com/suckhoedeodaimaimai-dev/Bail-block./actions/workflows/android-debug-apk.yml) chạy khi có commit mới trên `main` hoặc khi được khởi chạy thủ công trong GitHub Actions. Workflow cài dependencies, chạy kiểm tra TypeScript/lint/unit tests, tạo Android project bằng Expo và chạy Gradle `assembleDebug`. Sau khi build thành công, artifact `bell-clock-debug-arm64` chứa tệp `app-debug.apk` và được lưu 14 ngày.

Đây là APK debug, không phải bản phát hành Play Store và không dùng chữ ký phát hành. Cấu hình Android hiện chỉ nhắm ABI **`arm64-v8a`**; máy chỉ hỗ trợ ARM 32-bit không tương thích. Kiểm tra CI không thay thế thử nghiệm cài đặt, phát âm thanh/báo thức và điều hướng TalkBack trên điện thoại thật.
