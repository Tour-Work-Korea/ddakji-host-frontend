import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Alert, Pressable, Share, StyleSheet, Text, View} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import dayjs from 'dayjs';
import ShareIcon from '@assets/images/share_black.svg';
import CopyIcon from '@assets/images/copy_fill_black.svg';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import hostMeetApi from '@utils/api/hostMeetApi';

const origin = /^https:\/\/dev\.ddakji\.kr(?:\/|$)/i.test(process.env.API_BASE_URL ?? '')
  ? 'https://app-dev.ddakji.kr'
  : 'https://ddakji.kr';

const expiresAtMillis = value => Date.parse(`${value}+09:00`);

function Action({label, Icon, disabled, onPress}) {
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={styles.option}>
      {Icon && <Icon width={20} height={20} />}
      <Text style={[styles.label, disabled && styles.disabled]}>{label}</Text>
    </Pressable>
  );
}

export default function HostChatInvitationLink({partyId, canCopy, disabled}) {
  const scope = useRef(null);
  const pending = useRef(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);
  const [issued, setIssued] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const run = useCallback(async (operation, fallback) => {
    const signal = scope.current?.signal;
    if (!signal || signal.aborted || pending.current === signal) return;
    pending.current = signal;
    setBusy(true);
    setFeedback(null);
    try {
      await operation(signal);
    } catch (error) {
      if (signal.aborted) return;
      const body = error?.response?.data;
      const message = [body?.originalMessage, body?.message, body?.error]
        .find(value => typeof value === 'string' && value.trim());
      setFeedback({text: message ?? fallback, error: true});
    } finally {
      if (!signal.aborted) {
        pending.current = null;
        setBusy(false);
      }
    }
  }, []);

  const refresh = useCallback(() => run(async signal => {
    const {data} = await hostMeetApi.getPartyChatInvitationLink(partyId, signal);
    if (signal.aborted) return;
    if (typeof data?.active !== 'boolean') throw new Error('Invalid invitation status');
    setStatus(data);
    setIssued(previous => data.active && previous?.expiresAt === data.expiresAt ? previous : null);
  }, '초대 링크 상태를 불러오지 못했어요.'), [partyId, run]);

  useEffect(() => {
    const controller = new AbortController();
    scope.current = controller;
    refresh();
    return () => controller.abort();
  }, [refresh]);

  useEffect(() => {
    if (!status?.active) return;
    const expiresAt = expiresAtMillis(status.expiresAt);
    if (!Number.isFinite(expiresAt)) return;
    const timer = setTimeout(() => {
      setStatus(current => current?.expiresAt === status.expiresAt
        ? {...current, active: false, expiresAt: null}
        : current);
      setIssued(current => current?.expiresAt === status.expiresAt ? null : current);
    }, Math.max(0, expiresAt - Date.now()));
    return () => clearTimeout(timer);
  }, [status]);

  const issue = () => run(async signal => {
    const {data} = await hostMeetApi.issuePartyChatInvitationLink(partyId, signal);
    if (signal.aborted) return;
    setIssued(null);
    setStatus(previous => ({...previous, active: true, expiresAt: data?.expiresAt}));
    if (!/^[A-Za-z0-9_-]{43}$/.test(data?.token ?? '')) throw new Error('Invalid invitation token');

    const url = `${origin}/party/chat/invite/${encodeURIComponent(partyId)}#token=${data.token}`;
    setIssued({url, expiresAt: data.expiresAt});
    try {
      await Share.share({message: url});
    } catch {
      if (!signal.aborted) setFeedback({text: '초대 링크를 발급했어요. 다시 공유해 주세요.'});
    }
  }, '초대 링크를 발급하지 못했어요.');

  const revoke = () => run(async signal => {
    await hostMeetApi.revokePartyChatInvitationLink(partyId, signal);
    if (signal.aborted) return;
    setIssued(null);
    setStatus(previous => ({...previous, active: false, expiresAt: null}));
    setFeedback({text: '초대 링크를 회수했어요.'});
  }, '초대 링크를 회수하지 못했어요.');

  const confirmIssue = () => {
    if (!status.active) {
      issue();
      return;
    }
    Alert.alert('초대 링크를 재발급할까요?', '재발급하면 이전 링크는 바로 무효화돼요.', [
      {text: '취소', style: 'cancel'}, {text: '재발급', onPress: issue},
    ]);
  };
  const confirmRevoke = () => Alert.alert(
    '초대 링크를 회수할까요?', '이미 수락한 참여자는 채팅방에 남아요.', [
      {text: '취소', style: 'cancel'}, {text: '회수', style: 'destructive', onPress: revoke},
    ],
  );
  const shareLink = copy => run(async signal => {
    if (!issued || !status?.active) return;
    const {data} = await hostMeetApi.getPartyChatInvitationLink(partyId, signal);
    if (signal.aborted) return;
    if (typeof data?.active !== 'boolean') throw new Error('Invalid invitation status');
    setStatus(data);
    if (!data.active || data.expiresAt !== issued.expiresAt) {
      setIssued(null);
      setFeedback({text: '공유할 링크가 변경됐어요. 필요하면 다시 발급해 주세요.'});
      return;
    }
    if (copy) {
      Clipboard.setString(issued.url);
      setFeedback({text: '초대 링크를 복사했어요.'});
      return;
    }
    await Share.share({message: issued.url});
  }, copy ? '초대 링크를 복사하지 못했어요.' : '초대 링크를 공유하지 못했어요.');

  const actionsDisabled = disabled || busy;
  const expiresAt = status?.active && status.expiresAt &&
    `${dayjs(status.expiresAt).format('YYYY.MM.DD HH:mm')} (한국 시간)`;

  return (
    <View style={styles.section}>
      <Text style={styles.label}>공유 초대 링크</Text>
      {!status && !feedback && (
        <View accessible accessibilityLabel="초대 링크 상태 불러오는 중">
          <View style={styles.skeleton} />
          <View style={[styles.skeleton, styles.shortSkeleton]} />
        </View>
      )}
      {status && (
        <>
          <Text style={styles.detail}>{expiresAt ? `유효기간 ${expiresAt}까지` : '활성 링크 없음'}</Text>
          {status.remainingSlots != null && <Text style={styles.detail}>남은 외부 초대 인원 {status.remainingSlots}명</Text>}
          {status.active && !issued && <Text style={styles.detail}>링크를 다시 공유하려면 재발급해 주세요.</Text>}
          {status.active && issued && (
            <>
              <Action label="초대 링크 공유하기" Icon={ShareIcon} disabled={actionsDisabled}
                onPress={() => shareLink(false)} />
              {canCopy && <Action label="초대 링크 복사하기" Icon={CopyIcon}
                disabled={actionsDisabled} onPress={() => shareLink(true)} />}
            </>
          )}
          <Action label={status.active ? '초대 링크 재발급' : '초대 링크 발급'}
            disabled={actionsDisabled || status.remainingSlots === 0} onPress={confirmIssue} />
          {status.active && <Action label="초대 링크 회수" disabled={actionsDisabled} onPress={confirmRevoke} />}
        </>
      )}
      {(status || feedback) && <Action label="링크 상태 새로고침" disabled={actionsDisabled} onPress={refresh} />}
      {!!feedback && (
        <Text accessibilityLiveRegion="polite" style={[styles.detail, feedback.error && styles.error]}>
          {feedback.text}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {gap: 6},
  option: {flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44},
  label: {...FONTS.fs_14_semibold, color: COLORS.grayscale_900},
  detail: {...FONTS.fs_14_regular, color: COLORS.grayscale_700},
  disabled: {color: COLORS.grayscale_400},
  error: {color: COLORS.semantic_red},
  skeleton: {width: 180, height: 16, marginBottom: 8, borderRadius: 4, backgroundColor: COLORS.grayscale_200},
  shortSkeleton: {width: 132},
});
