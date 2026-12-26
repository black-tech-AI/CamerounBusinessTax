import React from 'react';
import { Text } from 'react-native';

export default function EmptyState({
  message = 'Aucune donnée',
}: {
  message?: string;
}) {
  return <Text>{message}</Text>;
}
