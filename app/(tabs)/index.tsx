import AsyncStorage from "@react-native-async-storage/async-storage";
import { createAudioPlayer, setAudioModeAsync } from "expo-audio";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Pressable,
  ScrollView,
  Text,
  View,
  type AppStateStatus,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScreenContainer } from "@/components/screen-container";
import {
  canScheduleExactAlarms,
  getNativeSettings,
  openExactAlarmSettings,
  setNativeAudioChannel,
  setNativeBellId,
  setNativeEnabled,
  setNativeScheduleWindow,
  setNativeSpeechLanguage,
  supportsNativeAlarm,
  type AudioChannel,
  type BellId,
  type SpeechLanguage,
} from "@/lib/alarm";
import { displayTime, nextHour } from "@/lib/clock";

const STORAGE_KEY = "bell-clock-settings-v1";
const VOICE_SAMPLE = require("../../assets/sounds/english_voice_sample.wav");
const VIETNAMESE_VOICE_SAMPLE = require("../../assets/sounds/vietnamese_voice_sample.wav");
const BELL_ASSETS: Record<BellId, number> = {
  grandfather: require("../../assets/sounds/grandfather.wav"),
  brass: require("../../assets/sounds/brass.wav"),
  wood: require("../../assets/sounds/wood.wav"),
  soft: require("../../assets/sounds/soft.wav"),
  big_ben: require("../../assets/sounds/big_ben.wav"),
};
const BELL_CHOICES: { id: BellId; title: string; description: string }[] = [
  { id: "grandfather", title: "Đồng hồ ông", description: "Tiếng chuông trầm, cổ điển" },
  { id: "brass", title: "Đồng thau", description: "Tiếng gõ sáng và vang" },
  { id: "wood", title: "Búa gõ nhẹ", description: "Tiếng gõ ngắn, dịu" },
  { id: "soft", title: "Chuông êm", description: "Âm ngân mềm, không chói" },
  { id: "big_ben", title: "Big Ben", description: "Một tiếng gõ chuông giờ Big Ben, lặp đúng số tiếng theo giờ" },
];
const AUDIO_CHANNELS: { id: AudioChannel; title: string; description: string }[] = [
  { id: "media", title: "Đa phương tiện", description: "Dùng âm lượng đa phương tiện của điện thoại" },
  { id: "ringtone", title: "Nhạc chuông", description: "Dùng âm lượng nhạc chuông của điện thoại" },
  { id: "alarm", title: "Báo thức", description: "Dùng âm lượng báo thức của điện thoại" },
];
const SPEECH_LANGUAGES: { id: SpeechLanguage; title: string; description: string }[] = [
  { id: "en", title: "Tiếng Anh", description: "Giọng nam Charon; đọc A.M. hoặc P.M." },
  { id: "vi", title: "Tiếng Việt", description: "Giọng nữ Sulafat; đọc rõ buổi sáng, buổi trưa, buổi chiều và buổi tối" },
];
const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const hourLabel = (hour: number) => `${String(hour).padStart(2, "0")}:00`;
const colors = {
  background: "#101820",
  card: "#1C2B36",
  cardSelected: "#263845",
  text: "#FFF9EF",
  muted: "#D1DCE4",
  accent: "#FFD166",
  green: "#B8F2D0",
  border: "#78909C",
};

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const [now, setNow] = useState(() => new Date());
  const [enabled, setEnabled] = useState(false);
  const [bellId, setBellId] = useState<BellId>("grandfather");
  const [audioChannel, setAudioChannel] = useState<AudioChannel>("alarm");
  const [speechLanguage, setSpeechLanguage] = useState<SpeechLanguage>("en");
  const [startHour, setStartHour] = useState(0);
  const [endHour, setEndHour] = useState(23);
  const [exactAllowed, setExactAllowed] = useState(false);
  const [ready, setReady] = useState(false);
  const [statusText, setStatusText] = useState("Đang kiểm tra cài đặt báo giờ…");
  const [previewing, setPreviewing] = useState<BellId | null>(null);
  const [voicePreviewing, setVoicePreviewing] = useState(false);
  const previewPlayer = useRef<ReturnType<typeof createAudioPlayer> | null>(null);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingEnable = useRef(false);

  const refreshNative = useCallback(async () => {
    if (!supportsNativeAlarm) {
      setExactAllowed(false);
      setEnabled(false);
      setStatusText("Bản xem trước: báo thức nền chỉ hoạt động trong APK Android đã cài.");
      setReady(true);
      return;
    }
    try {
      const [settings, allowed] = await Promise.all([getNativeSettings(), canScheduleExactAlarms()]);
      setExactAllowed(allowed);
      setBellId(settings.bellId);
      setAudioChannel(settings.audioChannel);
      setSpeechLanguage(settings.speechLanguage);
      setStartHour(settings.startHour);
      setEndHour(settings.endHour);
      if (pendingEnable.current && allowed) {
        pendingEnable.current = false;
        const result = await setNativeEnabled(true);
        setEnabled(result.enabled);
        setStatusText(result.enabled ? "Đã bật. Chuông tiếp theo theo giờ điện thoại." : "Chưa bật được báo giờ.");
      } else {
        setEnabled(settings.enabled && allowed);
        if (!allowed) setStatusText("Cần cho phép báo thức chính xác trong Cài đặt Android để chuông đúng giờ.");
        else if (settings.enabled) setStatusText("Đang bật — chuông tiếp theo theo giờ điện thoại.");
        else setStatusText("Đang tắt — hãy bật để nhận chuông mỗi giờ.");
      }
      setReady(true);
    } catch {
      setStatusText("Không đọc được trạng thái báo thức Android.");
      setReady(true);
    }
  }, []);

  useEffect(() => {
    const tick = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(tick);
  }, []);

  useEffect(() => {
    let alive = true;
    // Check native alarm readiness immediately; audio/storage setup must not hold
    // the main switch disabled while the app is opening.
    void Promise.resolve().then(refreshNative);
    void (async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: "doNotMix" });
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        if (stored) {
          const data = JSON.parse(stored) as { bellId?: BellId };
          if (alive && data.bellId && BELL_ASSETS[data.bellId]) setBellId(data.bellId);
        }
      } catch {
        // Audio preview can still be attempted with the platform's defaults.
      }
    })();
    return () => {
      alive = false;
      if (previewTimer.current) clearTimeout(previewTimer.current);
      previewPlayer.current?.remove();
    };
  }, [refreshNative]);

  useEffect(() => {
    const onChange = (state: AppStateStatus) => {
      if (state === "active") {
        setNow(new Date());
        void refreshNative();
      }
    };
    const listener = AppState.addEventListener("change", onChange);
    return () => listener.remove();
  }, [refreshNative]);

  const persistBell = async (id: BellId) => {
    setBellId(id);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ bellId: id }));
    await setNativeBellId(id);
    setStatusText(`${BELL_CHOICES.find((choice) => choice.id === id)?.title} — đã chọn.`);
  };

  const persistAudioChannel = async (channel: AudioChannel) => {
    setAudioChannel(channel);
    await setNativeAudioChannel(channel);
    const title = AUDIO_CHANNELS.find((choice) => choice.id === channel)?.title;
    setStatusText(`Đã chọn kênh ${title} cho chuông báo và lời đọc.`);
  };

  const persistScheduleWindow = async (nextStart: number, nextEnd: number) => {
    setStartHour(nextStart);
    setEndHour(nextEnd);
    await setNativeScheduleWindow(nextStart, nextEnd);
    setStatusText(`Giờ báo từ ${hourLabel(nextStart)} đến ${hourLabel(nextEnd)} theo giờ điện thoại.`);
  };

  const persistSpeechLanguage = async (language: SpeechLanguage) => {
    setSpeechLanguage(language);
    await setNativeSpeechLanguage(language);
    const choice = SPEECH_LANGUAGES.find((option) => option.id === language);
    setStatusText(`Đã chọn ${choice?.title}. ${choice?.description}.`);
  };

  const previewBell = (id: BellId) => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewPlayer.current?.remove();
    try {
      const player = createAudioPlayer(BELL_ASSETS[id]);
      previewPlayer.current = player;
      player.play();
      setPreviewing(id);
      setStatusText(`Đang nghe thử: ${BELL_CHOICES.find((choice) => choice.id === id)?.title}.`);
      previewTimer.current = setTimeout(() => {
        player.remove();
        if (previewPlayer.current === player) previewPlayer.current = null;
        setPreviewing(null);
      }, id === "big_ben" ? 4000 : 2300);
    } catch {
      setStatusText("Không phát được tiếng chuông thử trên thiết bị này.");
    }
  };

  const previewVoice = () => {
    if (previewTimer.current) clearTimeout(previewTimer.current);
    previewPlayer.current?.remove();
    try {
      const sample = speechLanguage === "vi" ? VIETNAMESE_VOICE_SAMPLE : VOICE_SAMPLE;
      const player = createAudioPlayer(sample);
      previewPlayer.current = player;
      player.play();
      setPreviewing(null);
      setVoicePreviewing(true);
      setStatusText(`Đang phát mẫu giọng ${speechLanguage === "vi" ? "tiếng Việt" : "tiếng Anh"} ngoại tuyến.`);
      previewTimer.current = setTimeout(() => {
        player.remove();
        if (previewPlayer.current === player) previewPlayer.current = null;
        setVoicePreviewing(false);
      }, 15000);
    } catch {
      setVoicePreviewing(false);
      setStatusText("Không phát được mẫu giọng trên thiết bị này.");
    }
  };

  const toggleAlarm = async () => {
    if (!ready) return;
    if (enabled) {
      await setNativeEnabled(false);
      setEnabled(false);
      pendingEnable.current = false;
      setStatusText("Đã tắt chuông báo giờ.");
      return;
    }
    const allowed = await canScheduleExactAlarms();
    setExactAllowed(allowed);
    if (!allowed) {
      pendingEnable.current = true;
      setStatusText("Hãy bật ‘Cho phép đặt báo thức và lời nhắc’ trong cài đặt Android, rồi quay lại ứng dụng.");
      await openExactAlarmSettings();
      return;
    }
    const result = await setNativeEnabled(true);
    setEnabled(result.enabled);
    setStatusText(result.enabled ? "Đã bật. Chuông tiếp theo theo giờ điện thoại." : "Không thể bật báo thức chính xác.");
  };

  const nextLabel = displayTime(nextHour(now));

  return (
    <ScreenContainer
      containerClassName="bg-[#101820]"
      style={{ flex: 1, backgroundColor: colors.background }}
    >
      <StatusBar style="light" />
      <ScrollView
        accessible={false}
        contentContainerStyle={{
          paddingHorizontal: 22,
          paddingTop: 16,
          paddingBottom: Math.max(insets.bottom, 20) + 26,
          gap: 22,
        }}
      >
        <View style={{ gap: 4 }}>
          <Text style={{ color: colors.accent, fontSize: 18, fontWeight: "800", letterSpacing: 1.2 }}>BELL CLOCK</Text>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 28, fontWeight: "800" }}>
            Đồng hồ chuông 12 giờ
          </Text>
        </View>

        <View
          accessible
          accessibilityRole="summary"
          accessibilityLabel={`Giờ hiện tại ${displayTime(now)}. Đồng hồ lấy giờ từ điện thoại.`}
          style={{ backgroundColor: colors.card, borderRadius: 26, borderWidth: 1, borderColor: colors.border, padding: 24, gap: 7 }}
        >
          <Text style={{ color: colors.muted, fontSize: 18, fontWeight: "700" }}>GIỜ ĐIỆN THOẠI</Text>
          <Text
            accessibilityLabel={`Bây giờ là ${displayTime(now)}`}
            style={{ color: colors.text, fontSize: 66, lineHeight: 78, fontWeight: "900", fontVariant: ["tabular-nums"] }}
            adjustsFontSizeToFit
            numberOfLines={1}
          >
            {displayTime(now)}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 18, lineHeight: 27 }}>
            Chuông lấy giờ trực tiếp từ đồng hồ Android.
          </Text>
        </View>

        <Pressable
          hitSlop={12}
          accessibilityRole="switch"
          accessibilityLabel="Bật hoặc tắt chuông báo mỗi giờ"
          accessibilityState={{ checked: enabled, disabled: !ready }}
          onPress={toggleAlarm}
          disabled={!ready}
          style={({ pressed }) => ({
            minHeight: 82,
            borderRadius: 20,
            paddingHorizontal: 20,
            paddingVertical: 16,
            backgroundColor: enabled ? "#1E4939" : colors.card,
            borderWidth: 2,
            borderColor: enabled ? colors.green : colors.border,
            opacity: pressed ? 0.82 : ready ? 1 : 0.65,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
          })}
        >
          <View style={{ flex: 1, gap: 5 }}>
            <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>
              {enabled ? "Chuông đang bật" : "Bật chuông mỗi giờ"}
            </Text>
            <Text style={{ color: colors.muted, fontSize: 17 }}>{enabled ? `Tiếp theo lúc ${nextLabel}` : "Gõ số tiếng tương ứng với giờ"}</Text>
          </View>
          <Text accessibilityElementsHidden style={{ color: enabled ? colors.green : colors.accent, fontSize: 30, fontWeight: "900" }}>
            {enabled ? "BẬT" : "TẮT"}
          </Text>
        </Pressable>

        <View style={{ gap: 12 }}>
          <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 24, fontWeight: "800" }}>
            Chọn tiếng chuông
          </Text>
          <Text style={{ color: colors.muted, fontSize: 17, lineHeight: 25 }}>
            Chạm “Nghe thử” để nghe một tiếng gõ. Khi báo giờ, ứng dụng sẽ gõ đủ số tiếng theo giờ.
          </Text>
          {BELL_CHOICES.map((choice) => {
            const selected = choice.id === bellId;
            const auditioning = previewing === choice.id;
            return (
              <View
                key={choice.id}
                style={{
                  backgroundColor: selected ? colors.cardSelected : colors.card,
                  borderWidth: 2,
                  borderColor: selected ? colors.accent : colors.border,
                  borderRadius: 18,
                  padding: 15,
                  gap: 12,
                }}
              >
                <Pressable
                  hitSlop={12}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${choice.title}. ${choice.description}${selected ? ". Đang chọn." : ". Chưa chọn."}`}
                  onPress={() => void persistBell(choice.id)}
                  style={{ minHeight: 50, justifyContent: "center", gap: 4 }}
                >
                  <Text style={{ color: colors.text, fontSize: 22, fontWeight: "800" }}>
                    {selected ? "●  " : "○  "}{choice.title}{selected ? " — ĐANG CHỌN" : ""}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 17 }}>{choice.description}</Text>
                </Pressable>
                <Pressable
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={`Nghe thử tiếng chuông ${choice.title}`}
                  accessibilityHint="Phát một tiếng gõ chuông để nghe thử."
                  onPress={() => previewBell(choice.id)}
                  style={({ pressed }) => ({
                    minHeight: 52,
                    borderRadius: 13,
                    backgroundColor: colors.accent,
                    alignItems: "center",
                    justifyContent: "center",
                    opacity: pressed ? 0.8 : 1,
                  })}
                >
                  <Text style={{ color: colors.background, fontSize: 19, fontWeight: "900" }}>
                    {auditioning ? "ĐANG NGHE…" : "NGHE THỬ MỘT TIẾNG"}
                  </Text>
                </Pressable>
              </View>
            );
          })}
          <Text
            accessibilityLabel="Ghi công tiếng gõ Big Ben: 12 Noon Hour Bell Strike, tác giả theblockofsound235, Freesound, giấy phép Creative Commons Ghi công 4.0. Đã cắt lấy một tiếng gõ và chuyển từ MP3 sang WAV mono 24 kilohertz. Nguồn Freesound.org/people/theblockofsound235/sounds/458297. Giấy phép Creative Commons.org/licenses/by/4.0."
            style={{ color: colors.muted, fontSize: 15, lineHeight: 23 }}
          >
            Tiếng gõ Big Ben: “12 Noon Hour Bell Strike” — theblockofsound235, Freesound, CC BY 4.0. Đã tách một tiếng gõ và chuyển MP3 sang WAV mono 24 kHz. Nguồn: freesound.org/people/theblockofsound235/sounds/458297 — Giấy phép: creativecommons.org/licenses/by/4.0.
          </Text>
        </View>

        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 18, gap: 14, borderWidth: 1, borderColor: colors.border }}>
          <Text accessibilityRole="header" style={{ color: colors.accent, fontSize: 21, fontWeight: "800" }}>Khung giờ báo</Text>
          <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 24 }}>
            Chọn giờ theo đồng hồ 24 giờ của điện thoại. Hai đầu khung giờ đều được báo; nếu giờ kết thúc sớm hơn giờ bắt đầu, khung sẽ đi qua nửa đêm. Chọn cùng một giờ ở hai mục để chỉ báo tại giờ đó.
          </Text>
          {[
            { key: "start" as const, title: "Giờ bắt đầu", selectedHour: startHour },
            { key: "end" as const, title: "Giờ kết thúc", selectedHour: endHour },
          ].map((group) => (
            <View key={group.key} accessible={false} style={{ gap: 10 }}>
              <Text accessibilityRole="header" style={{ color: colors.text, fontSize: 19, fontWeight: "800" }}>
                {group.title}: {hourLabel(group.selectedHour)}
              </Text>
              <View accessible={false} style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
                {HOURS.map((hour) => {
                  const selected = hour === group.selectedHour;
                  return (
                    <Pressable
                      key={`${group.key}-${hour}`}
                      hitSlop={4}
                      accessibilityRole="radio"
                      accessibilityLabel={`${group.title}, ${hourLabel(hour)}${selected ? ", đang chọn" : ", chưa chọn"}`}
                      accessibilityState={{ checked: selected }}
                      onPress={() => void persistScheduleWindow(group.key === "start" ? hour : startHour, group.key === "end" ? hour : endHour)}
                      style={{
                        width: "30%",
                        minHeight: 52,
                        borderRadius: 12,
                        borderWidth: 2,
                        borderColor: selected ? colors.accent : colors.border,
                        backgroundColor: selected ? colors.cardSelected : colors.background,
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Text style={{ color: colors.text, fontSize: 18, fontWeight: "800" }}>
                        {selected ? "● " : "○ "}{hourLabel(hour)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          ))}
        </View>

        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.border }}>
          <Text accessibilityRole="header" style={{ color: colors.accent, fontSize: 21, fontWeight: "800" }}>Kênh âm thanh Android</Text>
          <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 24 }}>
            Chọn một kênh âm lượng cho cả tiếng chuông và lời đọc. Bạn có thể điều chỉnh âm lượng của kênh đó bằng các nút âm lượng trên điện thoại.
          </Text>
          <View accessible={false} style={{ gap: 8 }}>
            {AUDIO_CHANNELS.map((channel) => {
              const selected = channel.id === audioChannel;
              return (
                <Pressable
                  key={channel.id}
                  hitSlop={6}
                  accessibilityRole="radio"
                  accessibilityLabel={`${channel.title}. ${channel.description}${selected ? ". Đang chọn cho chuông và lời đọc." : ". Chưa chọn."}`}
                  accessibilityState={{ checked: selected }}
                  onPress={() => void persistAudioChannel(channel.id)}
                  style={{
                    minHeight: 68,
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: selected ? colors.accent : colors.border,
                    backgroundColor: selected ? colors.cardSelected : colors.background,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    justifyContent: "center",
                    gap: 3,
                  }}
                >
                  <Text style={{ color: colors.text, fontSize: 19, fontWeight: "800" }}>
                    {selected ? "●  " : "○  "}{channel.title}{selected ? " — ĐANG CHỌN" : ""}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 22 }}>{channel.description}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 18, gap: 12, borderWidth: 1, borderColor: colors.border }}>
          <Text accessibilityRole="header" style={{ color: colors.accent, fontSize: 21, fontWeight: "800" }}>Chọn ngôn ngữ đọc giờ</Text>
          <Text style={{ color: colors.text, fontSize: 18, lineHeight: 27 }}>
            Chọn tiếng Anh hoặc tiếng Việt. Các bản ghi giọng nói được đóng gói sẵn trong ứng dụng, phát ngoại tuyến và không dùng Android Text-to-Speech.
          </Text>
          <View accessible={false} style={{ gap: 8 }}>
            {SPEECH_LANGUAGES.map((option) => {
              const selected = option.id === speechLanguage;
              return (
                <Pressable
                  key={option.id}
                  hitSlop={6}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${option.title}. ${option.description}${selected ? ". Đang chọn." : ". Chưa chọn."}`}
                  accessibilityHint={`Chọn ${option.title} làm ngôn ngữ đọc giờ.`}
                  onPress={() => void persistSpeechLanguage(option.id)}
                  style={{
                    minHeight: 68,
                    borderRadius: 14,
                    borderWidth: 2,
                    borderColor: selected ? colors.accent : colors.border,
                    backgroundColor: selected ? colors.cardSelected : colors.background,
                    paddingHorizontal: 14,
                    paddingVertical: 10,
                    justifyContent: "center",
                    gap: 3,
                  }}
                >
                  <Text style={{ color: colors.text, fontSize: 19, fontWeight: "800" }}>
                    {selected ? "●  " : "○  "}{option.title}{selected ? " — ĐANG CHỌN" : ""}
                  </Text>
                  <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 22 }}>{option.description}</Text>
                </Pressable>
              );
            })}
          </View>
          <Text style={{ color: colors.text, fontSize: 18, lineHeight: 27 }}>
            {speechLanguage === "vi"
              ? "Mẫu nghe thử dùng giọng nữ Sulafat, gồm lời chào buổi sáng, buổi trưa và buổi chiều."
              : "Mẫu nghe thử dùng giọng nam Charon, có ví dụ đọc giờ tiếng Anh."}
          </Text>
          <Pressable
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={`Nghe thử mẫu giọng đọc ${speechLanguage === "vi" ? "tiếng Việt, giọng nữ Sulafat" : "tiếng Anh, giọng nam Charon"} ngoại tuyến`}
            accessibilityHint="Phát bản ghi gồm lời chào và ví dụ đọc giờ bằng ngôn ngữ đã chọn."
            accessibilityState={{ busy: voicePreviewing }}
            onPress={previewVoice}
            style={({ pressed }) => ({ minHeight: 56, borderRadius: 13, backgroundColor: colors.accent, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.8 : 1 })}
          >
            <Text style={{ color: colors.background, fontSize: 19, fontWeight: "900" }}>
              {voicePreviewing ? "ĐANG NGHE MẪU…" : `NGHE THỬ GIỌNG ${speechLanguage === "vi" ? "TIẾNG VIỆT" : "TIẾNG ANH"}`}
            </Text>
          </Pressable>
        </View>

        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 18, gap: 10, borderWidth: 1, borderColor: colors.border }}>
          <Text accessibilityRole="header" style={{ color: colors.accent, fontSize: 21, fontWeight: "800" }}>Cách báo giờ</Text>
          <Text style={{ color: colors.text, fontSize: 18, lineHeight: 27 }}>
            {speechLanguage === "vi"
              ? "17:00: gõ 5 tiếng chuông, rồi đọc “Buổi chiều. Bây giờ là năm giờ.”"
              : "5:00 PM: gõ 5 tiếng, rồi đọc “It is five o&apos;clock”, tiếp theo đọc “P M”."}
          </Text>
          <Text style={{ color: colors.text, fontSize: 18, lineHeight: 27 }}>
            {speechLanguage === "vi"
              ? "6:00: chào buổi sáng. 12:00: chào buổi trưa. 13:00: chào buổi chiều. Nửa đêm: chúc ngủ ngon."
              : "6:00 AM: thêm “Good morning” và “A M”. 1:00 PM: thêm “Good afternoon” và “P M”. Nửa đêm: thêm “Good night” và “A M”."}
          </Text>
          <Text style={{ color: colors.muted, fontSize: 16, lineHeight: 24 }}>
            Sau tiếng chuông, ứng dụng phát các bản ghi tiếng {speechLanguage === "vi" ? "Việt bằng giọng nữ Sulafat" : "Anh bằng giọng nam Charon"} đã đóng gói sẵn, không dùng Android Text-to-Speech và không cần Internet.
          </Text>
        </View>

        {!exactAllowed && supportsNativeAlarm && (
          <Pressable
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel="Mở cài đặt cho phép báo thức chính xác"
            onPress={() => void openExactAlarmSettings()}
            style={{ minHeight: 60, padding: 16, borderRadius: 16, backgroundColor: "#4A2E19", borderWidth: 2, borderColor: colors.accent, justifyContent: "center" }}
          >
            <Text style={{ color: colors.text, fontSize: 18, lineHeight: 26, fontWeight: "700" }}>{statusText}</Text>
            <Text style={{ color: colors.accent, fontSize: 18, fontWeight: "900", marginTop: 6 }}>MỞ CÀI ĐẶT BÁO THỨC</Text>
          </Pressable>
        )}
        {(exactAllowed || !supportsNativeAlarm) && (
          <Text accessibilityLiveRegion="polite" style={{ color: enabled ? colors.green : colors.muted, fontSize: 17, lineHeight: 25 }}>
            {statusText}
          </Text>
        )}
        <Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>
          Nếu hãng điện thoại giới hạn hoạt động nền, hãy cho phép Bell Clock chạy nền và không hạn chế pin.
        </Text>
      </ScrollView>
    </ScreenContainer>
  );
}
