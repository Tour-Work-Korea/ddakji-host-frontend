import React, {useCallback, useEffect, useRef, useState} from 'react';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView,
  StyleSheet, Text, TextInput, View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useNavigation} from '@react-navigation/native';
import dayjs from 'dayjs';
import ChatIcon from '@assets/images/chat_black.svg';
import BellIcon from '@assets/images/bell_black.svg';
import CloseIcon from '@assets/images/x_gray.svg';
import Chevron from '@assets/images/chevron_right_black.svg';
import ButtonScarlet from '@components/ButtonScarlet';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import useKeyboardAwareScrollView from '@hooks/useKeyboardAwareScrollView';
import api from '@utils/api/hostMeetApi';
import settingsStyles from './Settings.styles';

const statuses = {
  SCHEDULED: '오픈 예정', INVITED: '초대 대기', PENDING: '준비 중',
  READY: '이용 가능', FAILED: '준비 중 오류가 발생했어요', CLOSED: '종료',
};
const errorMessage = (error, fallback) => {
  const body = error?.response?.data;
  return [body?.originalMessage, body?.message, body?.error]
    .find(value => typeof value === 'string' && value.trim()) ?? fallback;
};
const dateLabel = value => value && dayjs(value).isValid()
  ? dayjs(value).format('YYYY.MM.DD HH:mm')
  : null;

function Action({label, onPress, disabled}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress}
      style={styles.action}>
      <Text style={[styles.actionText, disabled && styles.disabled]}>{label}</Text>
    </Pressable>
  );
}

export function CommunicationSheet({mode, templateId, partyId, partyDate, onClose, insideRoom = false}) {
  const navigation = useNavigation();
  const isNote = mode === 'note';
  const title = isNote ? '전날 안내문' : '회차 채팅 관리';
  const [data, setData] = useState(null);
  const [value, setValue] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const {bottom} = useSafeAreaInsets();
  const {scrollRef, registerInput} = useKeyboardAwareScrollView();
  const input = registerInput(mode);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      if (isNote) {
        const response = await api.getPartyReminderNote(templateId);
        setData(response.data);
        setValue(response.data.note ?? '');
      } else {
        const [access, invitations] = await Promise.all([
          api.getPartyChatStatus(partyId),
          api.getPartyChatInvitations(partyId),
        ]);
        setData({access: access.data, invitations: invitations?.data ?? []});
      }
    } catch (err) {
      setError(errorMessage(err, '정보를 불러오지 못했어요.'));
    } finally {
      setLoading(false);
    }
  }, [isNote, partyId, templateId]);

  useEffect(() => { load(); }, [load]);

  const mutate = async (operation, onSuccess) => {
    if (busy.current) return;
    busy.current = true;
    setSaving(true);
    setError('');
    try {
      onSuccess(await operation());
    } catch (err) {
      setError(errorMessage(err, '변경 사항을 반영하지 못했어요.'));
    } finally {
      busy.current = false;
      setSaving(false);
    }
  };
  const saveNote = note => mutate(
    () => api.updatePartyReminderNote(templateId, note),
    ({data: saved}) => {
      setData(saved);
      setValue(saved.note ?? '');
      onClose();
    },
  );
  const invite = () => mutate(
    () => api.invitePartyChatUser(partyId, value.trim()),
    ({data: invitation}) => {
      setData(previous => ({
        ...previous,
        invitations: [
          ...previous.invitations.filter(item => item.userId !== invitation.userId),
          invitation,
        ],
      }));
      setValue('');
      load();
    },
  );
  const revoke = userId => Alert.alert('초대를 회수할까요?', '확정 예약자의 채팅 권한은 유지돼요.', [
    {text: '취소', style: 'cancel'},
    {text: '회수', style: 'destructive', onPress: () => mutate(
      () => api.revokePartyChatInvitation(partyId, userId),
      () => {
        setData(previous => ({
          ...previous,
          invitations: previous.invitations.filter(item => item.userId !== userId),
        }));
        load();
      },
    )},
  ]);
  const close = () => { if (!busy.current) onClose(); };
  const disabled = loading || saving;
  const opensAt = dateLabel(data?.access?.opensAt);
  const roomId = data?.access?.status === 'READY' ? data.access.roomId : null;
  const openRoom = () => {
    onClose();
    navigation.navigate('HostChatRoom', {roomId, partyId, title: '콘텐츠 채팅'});
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
        <View style={[styles.sheet, {paddingBottom: Math.max(bottom, 20)}]}>
          <View style={styles.row}>
            <Text style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={close} hitSlop={10}>
              <CloseIcon width={24} height={24} />
            </Pressable>
          </View>
          <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {!data && loading ? (
              <View accessible accessibilityLabel="불러오는 중" style={styles.content}>
                <View style={[styles.skeleton, {height: 16, width: '70%'}]} />
                <View style={[styles.skeleton, {height: isNote ? 104 : 44}]} />
                <View style={[styles.skeleton, {height: 40}]} />
              </View>
            ) : null}
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
            {!data && !loading && <Action label="다시 불러오기" onPress={load} />}
            {data && (
              <>
                {isNote ? (
                  <Text style={styles.body}>확정 예약자에게 보내는 전날 알림톡에 포함돼요. 같은 콘텐츠의 회차에 공통으로 적용돼요.</Text>
                ) : (
                  <>
                    <View style={styles.banner}>
                      <ChatIcon width={20} height={20} />
                      <View style={styles.grow}>
                        <Text style={styles.heading}>{partyDate ? `${partyDate} · ` : ''}{statuses[data.access.status] ?? '상태 확인 필요'}</Text>
                        {!!opensAt && data.access.status === 'SCHEDULED' && <Text style={styles.body}>오픈 예정 {opensAt}</Text>}
                      </View>
                      {roomId && !insideRoom ? (
                        <Action label="채팅방 열기" disabled={disabled} onPress={openRoom} />
                      ) : (
                        <Action label="새로고침" disabled={disabled} onPress={load} />
                      )}
                    </View>
                    <Text style={styles.heading}>회원 초대</Text>
                    <Text style={styles.body}>게딱지 회원 ID를 입력해 주세요. 초대받은 회원이 수락하면 채팅에 참여할 수 있어요.</Text>
                  </>
                )}
                <View onLayout={input.onLayout}>
                  <TextInput
                    accessibilityLabel={isNote ? '전날 안내문' : '게딱지 회원 ID'}
                    placeholder={isNote ? '예) 운동화를 지참해 주세요.' : '게딱지 회원 ID'}
                    placeholderTextColor={COLORS.grayscale_500}
                    value={value}
                    editable={!disabled}
                    onChangeText={setValue}
                    onFocus={input.onFocus}
                    multiline={isNote}
                    maxLength={isNote ? 200 : 19}
                    keyboardType={isNote ? 'default' : 'number-pad'}
                    style={[styles.input, isNote && styles.noteInput]}
                  />
                </View>
                {isNote && <Text style={styles.count}>{value.length}/200</Text>}
                <ButtonScarlet
                  title={saving ? '처리 중…' : isNote ? '저장하기' : '초대하기'}
                  disabled={disabled || (isNote
                    ? !value.trim() || value.trim() === data.note
                    : data.access.status === 'CLOSED' || !/^[1-9]\d{0,18}$/.test(value.trim()))}
                  onPress={isNote ? () => saveNote(value.trim()) : invite}
                />
                {isNote ? (
                  !!data.note && <Action label="안내문 삭제" disabled={disabled} onPress={() => Alert.alert(
                    '전날 안내문을 삭제할까요?', '저장된 사장님 안내문이 삭제돼요.', [
                      {text: '취소', style: 'cancel'},
                      {text: '삭제', style: 'destructive', onPress: () => saveNote(null)},
                    ],
                  )} />
                ) : (
                  <>
                    <Text style={styles.heading}>초대 목록</Text>
                    {data.invitations.length === 0 && <Text style={styles.body}>초대한 회원이 없어요.</Text>}
                    {data.invitations.map(item => (
                      <View key={item.userId} style={styles.invitation}>
                        <View style={styles.grow}>
                          <Text style={styles.heading}>회원 {item.userId} · {item.acceptedAt ? '수락 완료' : '수락 대기'}</Text>
                          {!item.acceptedAt && !!dateLabel(item.expiresAt) &&
                            <Text style={styles.body}>수락 기한 {dateLabel(item.expiresAt)}</Text>}
                        </View>
                        <Action label="회수" disabled={disabled} onPress={() => revoke(item.userId)} />
                      </View>
                    ))}
                  </>
                )}
              </>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export default function PartyCommunication({templateId, partyId, partyDate}) {
  const [mode, setMode] = useState(null);
  return (
    <View style={[settingsStyles.sectionCard, styles.entryCard]}>
      {[
        {id: 'note', label: '전날 안내문', Icon: BellIcon, enabled: templateId != null},
        {id: 'chat', label: '회차 채팅 관리', Icon: ChatIcon, enabled: partyId != null},
      ].map(({id, label, Icon, enabled}) => (
        <Pressable key={id} accessibilityRole="button" disabled={!enabled}
          onPress={() => setMode(id)} style={styles.entry}>
          <View style={styles.entryIcon}>
            <Icon width={id === 'note' ? 17 : 20} height={id === 'note' ? 17 : 20} />
          </View>
          <Text style={[styles.heading, styles.grow, !enabled && styles.disabled]}>{label}</Text>
          {enabled && <Chevron width={20} height={20} />}
        </Pressable>
      ))}
      {!!mode && <CommunicationSheet mode={mode} templateId={templateId} partyId={partyId}
        partyDate={partyDate} onClose={() => setMode(null)} />}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.modal_background},
  sheet: {maxHeight: '92%', paddingTop: 20, paddingHorizontal: 20, borderTopLeftRadius: 24,
    borderTopRightRadius: 24, backgroundColor: COLORS.grayscale_0},
  row: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between'},
  entryCard: {marginTop: 20, marginBottom: 12, gap: 8},
  entry: {flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44},
  entryIcon: {width: 20, height: 20, alignItems: 'center', justifyContent: 'center'},
  title: {...FONTS.fs_20_semibold, color: COLORS.grayscale_900},
  heading: {...FONTS.fs_14_semibold, color: COLORS.grayscale_900},
  body: {...FONTS.fs_14_regular, color: COLORS.grayscale_700},
  content: {gap: 10, paddingTop: 14, paddingBottom: 24},
  grow: {flex: 1},
  banner: {flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12,
    borderRadius: 10, backgroundColor: COLORS.grayscale_100},
  invitation: {flexDirection: 'row', alignItems: 'center', gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.grayscale_200},
  action: {minHeight: 44, justifyContent: 'center', paddingHorizontal: 8, alignSelf: 'flex-start'},
  actionText: {...FONTS.fs_14_semibold, color: COLORS.primary_blue},
  disabled: {color: COLORS.grayscale_400},
  input: {...FONTS.fs_14_regular, minHeight: 44, padding: 12, borderWidth: 1,
    borderColor: COLORS.grayscale_300, borderRadius: 8, color: COLORS.grayscale_900},
  noteInput: {height: 104, textAlignVertical: 'top'},
  count: {...FONTS.fs_12_medium, textAlign: 'right', color: COLORS.grayscale_600},
  error: {...FONTS.fs_14_regular, color: COLORS.semantic_red},
  skeleton: {borderRadius: 8, backgroundColor: COLORS.grayscale_200},
});
