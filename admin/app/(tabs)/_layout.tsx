import { Tabs } from 'expo-router';
export default function TabsLayout(){ return <Tabs screenOptions={{headerShown:false}}><Tabs.Screen name="index" options={{title:'Accueil'}} /><Tabs.Screen name="profile" options={{title:'Profil'}} /><Tabs.Screen name="settings" options={{title:'Param?tres'}} /><Tabs.Screen name="notifications" options={{title:'Notifications'}} /></Tabs>; }
