import React from 'react';
import {Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';
import {useNavigation} from '@react-navigation/native';
import dayjs from 'dayjs';
import Header from '@components/Header';
import ButtonScarlet from '@components/ButtonScarlet';
import ChatIcon from '@assets/images/chat_gray.svg';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import useHostChatRooms from '@hooks/useHostChatRooms';
import {chatUnreadCount} from '@utils/api/hostChatApi';

export default function HostChatInbox() {
  const navigation = useNavigation();
  const {rooms, error, loading, refresh} = useHostChatRooms();
  return (
    <View style={styles.container}>
      <Header title="채팅함" />
      <ScrollView contentContainerStyle={styles.content}>
        {loading && [0, 1, 2].map(index => (
          <View key={index} style={styles.row} accessibilityLabel="채팅방 불러오는 중">
            <View style={[styles.skeleton, styles.avatar]} />
            <View style={styles.details}>
              <View style={[styles.skeleton, styles.titleLine]} />
              <View style={[styles.skeleton, styles.previewLine]} />
            </View>
          </View>
        ))}
        {!!error && (
          <View style={styles.details}>
            <Text accessibilityRole="alert" style={styles.preview}>{error}</Text>
            <ButtonScarlet title="다시 불러오기" onPress={refresh} />
          </View>
        )}
        {!loading && !error && rooms.length === 0 && (
          <Text style={styles.empty}>참여 중인 콘텐츠 채팅방이 없어요.</Text>
        )}
        {rooms.map(room => {
          const unread = chatUnreadCount(room);
          return (
            <Pressable key={room.roomId} style={styles.row} accessibilityRole="button"
              onPress={() => navigation.navigate('HostChatRoom', {
                roomId: room.roomId, partyId: room.partyId, title: room.title,
              })}>
              <View style={styles.avatar}><ChatIcon width={24} height={24} /></View>
              <View style={styles.details}>
                <Text style={styles.title} numberOfLines={1}>{room.title || '콘텐츠 채팅'}</Text>
                <Text style={styles.preview} numberOfLines={1}>{room.lastMessagePreview || '아직 메시지가 없어요.'}</Text>
              </View>
              <View style={styles.meta}>
                {!!room.lastMessageAt && <Text style={styles.time}>{dayjs(room.lastMessageAt).format('M/D HH:mm')}</Text>}
                {unread > 0 && <Text style={styles.badge}>{unread > 99 ? '99+' : unread}</Text>}
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: COLORS.grayscale_0},
  content: {paddingHorizontal: 20, paddingBottom: 24},
  row: {minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.grayscale_200},
  avatar: {width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.grayscale_100},
  details: {flex: 1, gap: 6},
  title: {...FONTS.fs_16_semibold, color: COLORS.grayscale_900},
  preview: {...FONTS.fs_14_regular, color: COLORS.grayscale_600},
  meta: {alignItems: 'flex-end', gap: 5},
  time: {...FONTS.fs_12_medium, color: COLORS.grayscale_500},
  badge: {...FONTS.fs_12_medium, color: COLORS.grayscale_0, minWidth: 18,
    textAlign: 'center', paddingHorizontal: 4, borderRadius: 9, overflow: 'hidden',
    backgroundColor: COLORS.primary_orange},
  empty: {...FONTS.fs_14_regular, color: COLORS.grayscale_600, textAlign: 'center', marginTop: 40},
  skeleton: {backgroundColor: COLORS.grayscale_200},
  titleLine: {width: '58%', height: 16, borderRadius: 4},
  previewLine: {width: '80%', height: 14, borderRadius: 4},
});
