import React, {useRef, useState} from 'react';
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import CloseIcon from '@assets/images/x_gray.svg';
import ButtonScarlet from '@components/ButtonScarlet';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import useKeyboardAwareScrollView from '@hooks/useKeyboardAwareScrollView';
import hostMeetApi from '@utils/api/hostMeetApi';

const LIMIT = 255;

const PartyReviewActionModal = ({action, onClose, onSuccess, onConflict, requestDeletion = hostMeetApi.requestReviewDeletion}) => {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [conflicted, setConflicted] = useState(false);
  const pending = useRef(false);
  const {bottom} = useSafeAreaInsets();
  const {scrollRef, registerInput} = useKeyboardAwareScrollView();
  const input = registerInput('reviewAction');
  const isReply = action.type === 'reply';
  const title = isReply ? '답글 달기' : '삭제 요청';
  const close = () => {
    if (!pending.current) {
      onClose();
    }
  };

  const submit = async () => {
    const text = value.trim();
    if (!text || pending.current) {
      return;
    }
    pending.current = true;
    setSubmitting(true);
    setError('');
    try {
      if (isReply) {
        await hostMeetApi.postReviewReply(action.reviewId, text);
      } else {
        await requestDeletion(action.reviewId, text);
      }
      onSuccess(text);
      Toast.show({
        type: 'success',
        text1: isReply ? '답글을 등록했어요.' : '삭제 요청을 보냈어요.',
      });
    } catch (err) {
      const body = err?.response?.data;
      const message = [body?.originalMessage, body?.message, body?.error]
        .find(candidate => typeof candidate === 'string' && candidate.trim());
      setError(message ?? (isReply ? '답글을 등록하지 못했어요.' : '삭제 요청을 보내지 못했어요.'));
      if (!isReply && err?.response?.status === 409) {
        setConflicted(true);
        onConflict?.();
      }
      setSubmitting(false);
    } finally {
      pending.current = false;
    }
  };

  const confirm = () => {
    Keyboard.dismiss();
    Alert.alert(
      isReply ? '답글을 등록할까요?' : '리뷰 삭제를 요청할까요?',
      isReply ? '등록한 답글은 수정하거나 삭제할 수 없어요.' : '작성한 사유가 운영팀에 전달돼요.',
      [
        {text: '취소', style: 'cancel'},
        {text: isReply ? '등록' : '요청', onPress: submit},
      ],
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
        <View style={[styles.sheet, {paddingBottom: Math.max(bottom, 16)}]}>
          <View style={styles.header}>
            <Text style={styles.title}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={close} disabled={submitting} hitSlop={8}>
              <CloseIcon width={24} height={24} />
            </Pressable>
          </View>
          <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text style={styles.body}>{isReply ? '등록한 답글은 리뷰에 공개돼요.' : '리뷰 삭제 요청 사유를 입력해 주세요.'}</Text>
            <View onLayout={input.onLayout}>
              <TextInput
                accessibilityLabel={isReply ? '답글' : '삭제 요청 사유'}
                placeholder={isReply ? '답글을 작성해 주세요' : '삭제 요청 사유를 작성해 주세요'}
                placeholderTextColor={COLORS.grayscale_500}
                multiline
                maxLength={LIMIT}
                value={value}
                editable={!submitting && !conflicted}
                onChangeText={setValue}
                onFocus={input.onFocus}
                style={styles.input}
              />
            </View>
            <Text style={styles.count}>{value.length}/{LIMIT}</Text>
            {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          </ScrollView>
          <ButtonScarlet
            title={submitting ? '처리 중…' : isReply ? '등록하기' : '요청하기'}
            onPress={confirm}
            disabled={!value.trim() || submitting || conflicted}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {flex: 1, justifyContent: 'flex-end', backgroundColor: COLORS.modal_background},
  sheet: {
    maxHeight: '95%',
    paddingHorizontal: 20,
    paddingTop: 20,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    backgroundColor: COLORS.grayscale_0,
  },
  header: {flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12},
  title: {...FONTS.fs_20_semibold, color: COLORS.grayscale_900},
  content: {gap: 8, paddingBottom: 16},
  body: {...FONTS.fs_14_regular, color: COLORS.grayscale_800},
  input: {
    ...FONTS.fs_14_regular,
    height: 104,
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.grayscale_300,
    borderRadius: 8,
    textAlignVertical: 'top',
    color: COLORS.grayscale_900,
  },
  count: {...FONTS.fs_12_medium, color: COLORS.grayscale_600, textAlign: 'right'},
  error: {...FONTS.fs_14_regular, color: COLORS.semantic_red},
});

export default PartyReviewActionModal;
