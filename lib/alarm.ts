import { NativeModules, Platform } from "react-native";

export type BellId = "grandfather" | "brass" | "wood" | "soft" | "big_ben";
export type AudioChannel = "media" | "ringtone" | "alarm";
export type SpeechLanguage = "en" | "vi";

export type NativeAlarmSettings = {
  enabled: boolean;
  bellId: BellId;
  audioChannel: AudioChannel;
  speechLanguage: SpeechLanguage;
  startHour: number;
  endHour: number;
  exactAlarmAllowed: boolean;
};

type BellClockNative = {
  getSettings(): Promise<NativeAlarmSettings>;
  setEnabled(enabled: boolean): Promise<{ enabled: boolean; exactAlarmAllowed: boolean }>;
  setBellId(bellId: BellId): Promise<void>;
  setAudioChannel(channel: AudioChannel): Promise<void>;
  setSpeechLanguage(language: SpeechLanguage): Promise<void>;
  setScheduleWindow(startHour: number, endHour: number): Promise<void>;
  openExactAlarmSettings(): Promise<void>;
  canScheduleExactAlarms(): Promise<boolean>;
};

const native = NativeModules.BellClock as BellClockNative | undefined;

export const supportsNativeAlarm = Platform.OS === "android" && Boolean(native);

export async function getNativeSettings(): Promise<NativeAlarmSettings> {
  if (!native) {
    return {
      enabled: false,
      bellId: "grandfather",
      audioChannel: "alarm",
      speechLanguage: "en",
      startHour: 0,
      endHour: 23,
      exactAlarmAllowed: false,
    };
  }
  return native.getSettings();
}

export async function setNativeEnabled(enabled: boolean) {
  if (!native) return { enabled: false, exactAlarmAllowed: false };
  return native.setEnabled(enabled);
}

export async function setNativeBellId(bellId: BellId) {
  await native?.setBellId(bellId);
}

export async function setNativeAudioChannel(channel: AudioChannel) {
  await native?.setAudioChannel(channel);
}

export async function setNativeSpeechLanguage(language: SpeechLanguage) {
  await native?.setSpeechLanguage(language);
}

export async function setNativeScheduleWindow(startHour: number, endHour: number) {
  await native?.setScheduleWindow(startHour, endHour);
}

export async function canScheduleExactAlarms() {
  if (!native) return false;
  return native.canScheduleExactAlarms();
}

export async function openExactAlarmSettings() {
  await native?.openExactAlarmSettings();
}
