import { Tabs } from 'expo-router';
import { BottomNav } from '../../components/navigation/BottomNav';

export default function TabsLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
      }}
      tabBar={({ state }) => {
        const routeName = state.routes[state.index].name;
        const currentRoute = routeName === 'index' ? 'home' : routeName;
        return <BottomNav currentRoute={currentRoute as 'home' | 'chat' | 'profile'} />;
      }}
    >
      <Tabs.Screen name="index" />
      <Tabs.Screen name="chat" />
      <Tabs.Screen name="profile" />
    </Tabs>
  );
}
