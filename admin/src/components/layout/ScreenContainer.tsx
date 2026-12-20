import React from 'react';
import { View, ViewProps } from 'react-native';
export default function ScreenContainer(props:ViewProps){ return <View style={[{flex:1}, props.style]} {...props} />; }
