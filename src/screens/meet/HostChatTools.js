import React, {useEffect, useRef, useState} from 'react';
import {
  KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet,
  Switch, Text, View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import CloseIcon from '@assets/images/chat_close_black.svg';
import PersonIcon from '@assets/images/person20_black.svg';
import BellIcon from '@assets/images/bell_black.svg';
import Chevron from '@assets/images/chevron_right_black.svg';
import ButtonScarlet from '@components/ButtonScarlet';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import {hostChatRoomSession} from '@utils/api/hostChatApi';

function messageFor(error, fallback) {
  const body = error?.response?.data;
  return [body?.originalMessage, body?.message, body?.error]
    .find(value => typeof value === 'string' && value.trim()) ?? fallback;
}

export default function HostChatTools({roomId, onExit, onInvitations, messages}) {
  const {bottom} = useSafeAreaInsets();
  const [room, setRoom] = useState(null);
  const [members, setMembers] = useState([]);
  const [profiles, setProfiles] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setError('');
      try {
        const session = hostChatRoomSession(roomId);
        const [detail, list] = await Promise.all([
          session.detail(controller.signal), session.members(controller.signal),
        ]);
        if (controller.signal.aborted) return;
        const roomMembers = list.data;
        const myRole = detail.data.myMemberRole;
        const matchingRole = myRole
          ? roomMembers.filter(member => member.role === myRole)
          : [];
        const myMemberId = detail.data.hostUserId ??
          (matchingRole.length === 1 ? matchingRole[0].userId : null);
        const participants = roomMembers.filter(member =>
          myMemberId == null || String(member.userId) !== String(myMemberId),
        );
        setRoom(detail.data);
        setMembers(participants);
        const names = await Promise.allSettled(participants.map(async member => {
          const {data} = await session.profile(member.userId, controller.signal);
          return [String(member.userId), data.displayName];
        }));
        if (!controller.signal.aborted) {
          setProfiles(Object.fromEntries(names
            .filter(result => result.status === 'fulfilled')
            .map(result => result.value)));
        }
      } catch (err) {
        if (!controller.signal.aborted) setError(messageFor(err, '채팅방 정보를 불러오지 못했어요.'));
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [roomId, reload]);


  const toggleNotification = async enabled => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    setError('');
    try {
      await hostChatRoomSession(roomId).notification(enabled);
      setRoom(previous => ({...previous, notificationEnabled: enabled}));
    } catch (err) {
      setError(messageFor(err, '채팅 알림 설정을 저장하지 못했어요.'));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onExit}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, {paddingBottom: Math.max(bottom, 20)}]}>
          <View style={styles.row}>
            <Text style={styles.title}>채팅방 관리</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={onExit} hitSlop={8}>
              <CloseIcon width={22} height={22} />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {!room && loading && [0, 1, 2].map(key => (
              <View key={key} style={styles.skeleton} accessibilityLabel="불러오는 중" />
            ))}
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            {!!error && !room && <ButtonScarlet title="다시 불러오기" onPress={() => setReload(value => value + 1)} />}
            <Pressable accessibilityRole="button" style={styles.option} onPress={onInvitations}>
              <View style={styles.icon}><PersonIcon width={20} height={20} /></View>
              <Text style={[styles.heading, styles.grow]}>참여자 초대·회수</Text>
              <Chevron width={20} height={20} />
            </Pressable>
            {room && (
              <>
                <View style={styles.option}>
                  <View style={styles.icon}><BellIcon width={16} height={16} /></View>
                  <Text style={[styles.heading, styles.grow]}>이 방 알림</Text>
                  <Switch accessibilityLabel="이 방 알림" value={!!room.notificationEnabled}
                    disabled={saving} onValueChange={toggleNotification}
                    trackColor={{true: COLORS.primary_blue}} />
                </View>
                {!!room.noticeContent && <View style={styles.result}>
                  <Text style={styles.heading}>채팅방 공지</Text>
                  <Text style={styles.body}>{room.noticeContent}</Text>
                </View>}
                <Text style={styles.heading}>참여자 {members.length}명</Text>
                {members.map(member => {
                  const message = messages?.find(item =>
                    String(item.senderUserId) === String(member.userId) && item.senderName,
                  );
                  const name = profiles?.[member.userId]?.trim() || message?.senderName;
                  return (
                    <View key={member.userId} style={styles.option}>
                      <View style={styles.icon}><PersonIcon width={20} height={20} /></View>
                      {!name && profiles === null ? (
                        <View style={styles.nameSkeleton} accessibilityLabel="닉네임 불러오는 중" />
                      ) : (
                        <Text style={styles.body}>{name || `회원 ${member.userId}`}</Text>
                      )}
                    </View>
                  );
                })}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.modal_background},
  sheet: {maxHeight: '90%', paddingTop: 20, paddingHorizontal: 20,
    borderTopLeftRadius: 24, borderTopRightRadius: 24, backgroundColor: COLORS.grayscale_0},
  row: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  title: {...FONTS.fs_20_semibold, color: COLORS.grayscale_900},
  content: {gap: 12, paddingTop: 14, paddingBottom: 14},
  option: {flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44},
  icon: {width: 24, height: 24, alignItems: 'center', justifyContent: 'center'},
  nameSkeleton: {width: 84, height: 14, borderRadius: 4, backgroundColor: COLORS.grayscale_200},
  result: {gap: 5, padding: 12, borderRadius: 12, backgroundColor: COLORS.grayscale_100},
  grow: {flex: 1},
  heading: {...FONTS.fs_14_semibold, color: COLORS.grayscale_900},
  body: {...FONTS.fs_14_regular, color: COLORS.grayscale_700},
  skeleton: {height: 44, borderRadius: 12, backgroundColor: COLORS.grayscale_200},
  error: {...FONTS.fs_14_regular, color: COLORS.semantic_red},
});
