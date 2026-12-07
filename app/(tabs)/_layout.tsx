import { Tabs } from "expo-router";
export default function TabLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarStyle: { display: "none" } }}>
      <Tabs.Screen
        name="index"
        options={{
          title: "Đồng hồ chuông",
          tabBarAccessibilityLabel: "Màn hình đồng hồ chuông",
        }}
      />
    </Tabs>
  );
}
