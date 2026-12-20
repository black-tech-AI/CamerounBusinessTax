import { Drawer } from 'expo-router/drawer';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function DrawerLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Drawer screenOptions={{ drawerPosition: 'left', headerShown: true }}>
        <Drawer.Screen name="index" options={{ title: 'Accueil' }} />
        <Drawer.Screen name="profile" options={{ title: 'Profil' }} />
        <Drawer.Screen name="settings" options={{ title: 'Param?tres' }} />
        <Drawer.Screen name="notifications" options={{ title: 'Notifications' }} />
      </Drawer>
    </GestureHandlerRootView>
  );
}
