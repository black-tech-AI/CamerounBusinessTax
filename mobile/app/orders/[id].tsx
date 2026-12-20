import { useLocalSearchParams } from 'expo-router';
import { View, Text } from 'react-native';
export default function OrderDetail(){ const {id}=useLocalSearchParams(); return <View style={{flex:1,alignItems:'center',justifyContent:'center'}}><Text>Commande {String(id)}</Text></View>; }
