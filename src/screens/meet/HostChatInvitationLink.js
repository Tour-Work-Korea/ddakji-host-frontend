import React, {useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import ShareIcon from '@assets/images/share_black.svg';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import {createPartyChatInvitationLink} from '@utils/api/hostMeetApi';

const origin = /^https:\/\/dev\.ddakji\.kr(?:\/|$)/i.test(process.env.API_BASE_URL ?? '')
  ? 'https://app-dev.ddakji.kr'
  : 'https://ddakji.kr';

export default function HostChatInvitationLink({partyId, disabled}) {
  const copying = useRef(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const copy = async () => {
    if (copying.current) return;
    copying.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      const {data} = await createPartyChatInvitationLink(partyId);
      if (!/^[A-Za-z0-9_-]{43}$/.test(data?.token ?? '')) {
        throw new Error('Invalid invitation token');
      }
      Clipboard.setString(`${origin}/contents/chat/invite/${encodeURIComponent(partyId)}#token=${data.token}`);
      setFeedback({text: '초대 링크를 복사했어요.'});
    } catch (error) {
      const body = error?.response?.data;
      const text = [body?.originalMessage, body?.message, body?.error]
        .find(value => typeof value === 'string' && value.trim());
      setFeedback({text: text ?? '초대 링크를 만들지 못했어요.', error: true});
    } finally {
      copying.current = false;
      setBusy(false);
    }
  };

  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityState={{busy, disabled: disabled || busy}}
        disabled={disabled || busy} onPress={copy} style={styles.option}>
        <View style={styles.icon}><ShareIcon width={20} height={20} /></View>
        <Text style={styles.label}>{busy ? '초대 링크 만드는 중…' : '초대 링크 복사하기'}</Text>
      </Pressable>
      {!!feedback && (
        <Text accessibilityLiveRegion="polite" style={[styles.feedback, feedback.error && styles.error]}>
          {feedback.text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  option: {flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44},
  icon: {width: 24, height: 24, alignItems: 'center', justifyContent: 'center'},
  label: {...FONTS.fs_14_semibold, color: COLORS.grayscale_900},
  feedback: {...FONTS.fs_14_regular, color: COLORS.grayscale_700, marginLeft: 34},
  error: {color: COLORS.semantic_red},
});
