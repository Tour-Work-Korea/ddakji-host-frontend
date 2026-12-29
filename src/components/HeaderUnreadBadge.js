import React from 'react';
import {Text, View} from 'react-native';
import {FONTS} from '@constants/fonts';

export default function HeaderUnreadBadge({count = 0, styles}) {
  if (count <= 0) return null;

  return (
    <View style={styles.unreadBadge}>
      <Text style={[FONTS.fs_12_medium, styles.unreadBadgeText]}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}
