import React from 'react';
import { Text } from 'react-native';
export default function EmptyState({message='Aucune donn?e'}:{message?:string}){ return <Text>{message}</Text>; }
