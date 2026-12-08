import fs from "node:fs/promises";
import path from "node:path";
import {
  withAppBuildGradle,
  withAndroidManifest,
  withDangerousMod,
  withMainApplication,
  type ConfigPlugin,
} from "@expo/config-plugins";

const PERMISSIONS = [
  "android.permission.SCHEDULE_EXACT_ALARM",
  "android.permission.RECEIVE_BOOT_COMPLETED",
  "android.permission.FOREGROUND_SERVICE",
  "android.permission.FOREGROUND_SERVICE_MEDIA_PLAYBACK",
  "android.permission.WAKE_LOCK",
  "android.permission.POST_NOTIFICATIONS",
];

const withBellClockAndroid: ConfigPlugin = (config) => {
  config = withAndroidManifest(config, (mod) => {
    const manifest = mod.modResults.manifest;
    const existingPermissions = manifest["uses-permission"] ?? [];
    const existingNames = new Set(existingPermissions.map((permission) => permission.$["android:name"]));
    for (const permission of PERMISSIONS) {
      if (!existingNames.has(permission)) {
        existingPermissions.push({ $: { "android:name": permission } });
      }
    }
    manifest["uses-permission"] = existingPermissions;

    const app = manifest.application?.[0];
    if (app) {
      app.receiver = app.receiver ?? [];
      const receiverName = ".nativebridge.BellClockReceiver";
      if (!app.receiver.some((receiver) => receiver.$["android:name"] === receiverName)) {
        app.receiver.push({
          $: {
            "android:name": receiverName,
            "android:enabled": "true",
            "android:exported": "false",
          },
          "intent-filter": [
            {
              action: [
                { $: { "android:name": "space.manus.bellclock.ACTION_HOURLY_CHIME" } },
                { $: { "android:name": "android.intent.action.BOOT_COMPLETED" } },
                { $: { "android:name": "android.intent.action.TIME_SET" } },
                { $: { "android:name": "android.intent.action.TIMEZONE_CHANGED" } },
                { $: { "android:name": "android.intent.action.MY_PACKAGE_REPLACED" } },
              ],
            },
          ],
        });
      }
      app.service = app.service ?? [];
      if (!app.service.some((service) => service.$["android:name"] === ".nativebridge.BellRingService")) {
        app.service.push({
          $: {
            "android:name": ".nativebridge.BellRingService",
            "android:enabled": "true",
            "android:exported": "false",
            "android:foregroundServiceType": "mediaPlayback",
          },
        });
      }
    }
    return mod;
  });

  config = withAppBuildGradle(config, (mod) => {
    const contents = mod.modResults.contents;
    const marker = 'bundleCommand = "export:embed"';
    const setting = /^\s*debuggableVariants\s*=.*$/m;
    if (setting.test(contents)) {
      mod.modResults.contents = contents.replace(setting, "    debuggableVariants = []");
    } else if (contents.includes(marker)) {
      mod.modResults.contents = contents.replace(marker, `${marker}\n    debuggableVariants = []`);
    } else {
      throw new Error("Could not configure embedded JavaScript bundle for Android debug builds");
    }
    return mod;
  });

  config = withMainApplication(config, (mod) => {
    const packageName = config.android?.package;
    if (!packageName) throw new Error("Bell Clock needs android.package in app.config.ts");
    const nativePackage = `${packageName}.nativebridge`;
    let contents = mod.modResults.contents;
    const importLine = `import ${nativePackage}.BellClockPackage`;
    if (!contents.includes(importLine)) {
      contents = contents.replace(/(package [^\n]+\n)/, `$1\n${importLine}\n`);
    }
    if (!contents.includes("add(BellClockPackage())")) {
      const patterns = [
        /(PackageList\(this\)\.packages\.apply\s*\{)/,
        /(PackageList\(this\)\.packages\.toMutableList\(\)\s*\.apply\s*\{)/,
      ];
      const pattern = patterns.find((candidate) => candidate.test(contents));
      if (!pattern) throw new Error("Could not register BellClockPackage in generated MainApplication.kt");
      contents = contents.replace(pattern, `$1\n      add(BellClockPackage())`);
    }
    mod.modResults.contents = contents;
    return mod;
  });

  config = withDangerousMod(config, ["android", async (mod) => {
    const packageName = config.android?.package;
    if (!packageName) throw new Error("Bell Clock needs android.package in app.config.ts");
    const root = mod.modRequest.platformProjectRoot;
    const nativePackage = `${packageName}.nativebridge`;
    const javaPath = nativePackage.replace(/\./g, "/");
    const targetDir = path.join(root, "app/src/main/java", javaPath);
    await fs.mkdir(targetDir, { recursive: true });
    const source = path.join(mod.modRequest.projectRoot, "modules/bell-clock-android/BellClockNative.kt");
    const kotlin = (await fs.readFile(source, "utf8")).replaceAll("__BELL_PACKAGE__", nativePackage);
    await fs.writeFile(path.join(targetDir, "BellClockNative.kt"), kotlin);

    const rawDir = path.join(root, "app/src/main/res/raw");
    await fs.mkdir(rawDir, { recursive: true });
    const sounds = [
      "grandfather", "brass", "wood", "soft", "big_ben",
      ...Array.from({ length: 12 }, (_, index) => `hour_${index + 1}`),
      "greeting_morning", "greeting_afternoon", "greeting_night", "am", "pm",
      ...Array.from({ length: 24 }, (_, hour) => `hour_vi_${hour}`),
    ];
    for (const sound of sounds) {
      await fs.copyFile(
        path.join(mod.modRequest.projectRoot, `assets/sounds/${sound}.wav`),
        path.join(rawDir, `${sound}.wav`),
      );
    }
    return mod;
  }]);

  return config;
};

export default withBellClockAndroid;
