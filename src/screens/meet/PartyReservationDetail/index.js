import React, {useEffect, useRef, useState} from 'react';
import {ScrollView, TouchableOpacity, View} from 'react-native';
import Clipboard from '@react-native-clipboard/clipboard';
import dayjs from 'dayjs';
import Toast from 'react-native-toast-message';
import Text from '@components/ScalableText';
import Header from '@components/Header';
import ButtonWhite from '@components/ButtonWhite';
import AlertModal from '@components/modals/AlertModal';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import hostMeetApi from '@utils/api/hostMeetApi';
import {formatPhoneNumber} from '@utils/formatPhoneNumber';
import styles from '../../guesthouse/MyGuesthouseReservationDetail/MyGuesthouseReservationDetail.styles';

const DIRECT_INPUT = '직접 입력';
const REASONS = ['콘텐츠 정원 초과', '숙소 내부 사정', '예약 조건 미충족', DIRECT_INPUT];
const STATUS = {
  PENDING: ['대기', COLORS.secondary_yellow, COLORS.semantic_yellow],
  CONFIRMED: ['확정', COLORS.secondary_blue, COLORS.semantic_blue],
  REJECTED: ['반려', COLORS.secondary_brown, COLORS.semantic_brown],
  CANCELLED: ['취소', COLORS.secondary_red, COLORS.semantic_red],
  PAYMENT_EXPIRED: ['만료', COLORS.secondary_red, COLORS.semantic_red],
  COMPLETED: ['완료', COLORS.grayscale_300, COLORS.grayscale_0],
};
const PAYMENT_STATUS = {
  PENDING: '결제 대기',
  DONE: '결제 완료',
  CANCELED: '결제 취소',
  PARTIAL_CANCELED: '부분 취소',
  FAILED: '결제 실패',
};
const CANCELLED_BY = {USER: '신청자', HOST: '호스트', ADMIN: '관리자', SYSTEM: '시스템'};

const formatDateTime = value => value && dayjs(value).isValid()
  ? dayjs(value).format('YYYY.MM.DD HH:mm')
  : null;
const won = value => value == null ? null : `${Number(value).toLocaleString('ko-KR')}원`;
const errorMessage = (error, fallback) => {
  const body = error?.response?.data;
  return [body?.originalMessage, body?.message, body?.error]
    .find(value => typeof value === 'string' && value.trim()) ?? fallback;
};

function InfoRow({label, value, onPress}) {
  if (value == null || value === '') return null;
  const text = <Text style={[FONTS.fs_14_medium, styles.infoValue]}>{value}</Text>;
  return (
    <View style={styles.infoRow}>
      <Text style={[FONTS.fs_14_medium, styles.infoLabel]}>{label}</Text>
      {onPress ? (
        <TouchableOpacity onPress={onPress} accessibilityRole="button"
          accessibilityLabel={`${label} ${value}, 복사`}>
          {text}
        </TouchableOpacity>
      ) : text}
    </View>
  );
}

function Section({title, children}) {
  return (
    <>
      <View style={styles.divider} />
      <View style={styles.section}>
        <Text style={[FONTS.fs_16_semibold, styles.sectionTitle]}>{title}</Text>
        {children}
      </View>
    </>
  );
}

function DetailSkeleton() {
  return (
    <View accessible accessibilityLabel="신청 상세를 불러오는 중">
      <View style={styles.headerRow}>
        <View style={[styles.statusBadge, {backgroundColor: COLORS.grayscale_200}]} />
        <View style={{width: '30%', height: 18, borderRadius: 4, backgroundColor: COLORS.grayscale_200}} />
      </View>
      {[4, 3, 3].map((count, index) => (
        <View key={index} style={styles.section}>
          {Array.from({length: count}, (_, row) => (
            <View key={row} style={[styles.infoRow, {height: 20}]}>
              <View style={{width: '22%', height: 12, borderRadius: 4, backgroundColor: COLORS.grayscale_200}} />
              <View style={{width: '32%', height: 12, borderRadius: 4, backgroundColor: COLORS.grayscale_200}} />
            </View>
          ))}
          <View style={styles.divider} />
        </View>
      ))}
    </View>
  );
}

export default function PartyReservationDetail({route}) {
  const {reservationId, partyTitle, partyDate} = route.params ?? {};
  const [reservation, setReservation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [revision, setRevision] = useState(0);
  const [decision, setDecision] = useState(null);
  const [reason, setReason] = useState('');
  const [customReason, setCustomReason] = useState('');
  const [reasonOpen, setReasonOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [decisionError, setDecisionError] = useState('');
  const submitting = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      setLoading(true);
      setLoadError('');
      try {
        if (!/^[1-9]\d*$/.test(String(reservationId))) {
          throw new Error('Missing reservation ID');
        }
        const {data} = await hostMeetApi.getPartyReservationDetail(reservationId, controller.signal);
        if (!data?.reservationId) throw new Error('Missing reservation detail');
        if (!controller.signal.aborted) setReservation(data);
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(errorMessage(error, '신청 상세를 불러오지 못했어요.'));
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    };
    load();
    return () => controller.abort();
  }, [reservationId, revision]);

  const openDecision = action => {
    setReason('');
    setCustomReason('');
    setReasonOpen(false);
    setDecisionError('');
    setDecision(action);
  };
  const closeDecision = () => {
    if (!submitting.current) setDecision(null);
  };
  const rejecting = decision === 'reject';
  const finalReason = reason === DIRECT_INPUT ? customReason.trim() : reason;

  const submit = async () => {
    if (!decision || submitting.current || !reservation?.partyId ||
        (rejecting ? !reservation.canReject || !finalReason : !reservation.canApprove)) return;

    submitting.current = true;
    setSaving(true);
    setDecisionError('');
    try {
      await hostMeetApi.approvePartyReservation(
        reservation.partyId, reservationId, !rejecting, rejecting ? finalReason : '',
      );
      setReservation(previous => ({
        ...previous,
        canApprove: false,
        canReject: false,
        status: rejecting ? 'CANCELLED' : 'CONFIRMED',
        approvalStatus: rejecting ? 'REJECTED' : 'APPROVED',
        ...(rejecting && {cancelReason: finalReason, actionTime: null}),
      }));
      setDecision(null);
      Toast.show({type: 'success', text1: rejecting ? '신청이 반려되었습니다.' : '신청이 승인되었습니다.'});
      setRevision(value => value + 1);
    } catch (error) {
      setDecisionError(errorMessage(error, rejecting ? '신청 반려를 실패했어요.' : '신청 승인을 실패했어요.'));
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  const status = reservation?.approvalStatus === 'REJECTED' ? 'REJECTED' : reservation?.status;
  const [statusLabel, badgeBackground, badgeText] = STATUS[status] ?? ['–', COLORS.grayscale_200, COLORS.grayscale_700];
  const phone = formatPhoneNumber(reservation?.phoneNumber);
  const payment = reservation?.payment;
  const copyPhone = () => {
    Clipboard.setString(reservation.phoneNumber);
    Toast.show({type: 'success', text1: '전화번호를 복사했어요.'});
  };

  return (
    <View style={styles.container}>
      <Header title="신청 상세정보" />
      <ScrollView style={styles.body} contentContainerStyle={styles.contentContainer}>
        {!reservation && loading && <DetailSkeleton />}
        {!!loadError && (
          <View style={styles.section}>
            <Text accessibilityRole="alert" style={styles.highlightText}>{loadError}</Text>
            <ButtonWhite title="다시 시도" onPress={() => setRevision(value => value + 1)} />
          </View>
        )}
        {reservation && (
          <>
            <View style={styles.headerRow}>
              <View style={[styles.statusBadge, {backgroundColor: badgeBackground}]}>
                <Text style={[FONTS.fs_14_semibold, {color: badgeText}]}>{statusLabel}</Text>
              </View>
              <View style={styles.headerTextWrap}>
                <Text style={[FONTS.fs_16_semibold, styles.nameText]}>{reservation.reserverName}</Text>
                {reservation.approvalStatus === 'WAITING_HOST' && (
                  <Text style={[FONTS.fs_12_medium, styles.highlightText]}>호스트 승인 대기</Text>
                )}
              </View>
            </View>
            <View style={styles.section}>
              <InfoRow label="신청자" value={reservation.reserverName} />
              <InfoRow label="성별" value={{MALE: '남성', FEMALE: '여성'}[reservation.gender]} />
              <InfoRow label="출생년도" value={reservation.birthYear} />
              <InfoRow label="전화번호" value={phone} onPress={copyPhone} />
              <InfoRow label="신청번호" value={String(reservationId)} />
            </View>

            <Section title="신청내역">
              <InfoRow label="콘텐츠" value={partyTitle} />
              <InfoRow label="회차 날짜" value={partyDate && dayjs(partyDate).format('YYYY.MM.DD')} />
              <InfoRow label="숙박 여부" value={reservation.isGuest == null ? null : reservation.isGuest ? '숙박객' : '비숙박객'} />
              <InfoRow label={reservation.isCanceled || status === 'CANCELLED' || status === 'REJECTED' ? '취소 일시' : '신청 일시'}
                value={formatDateTime(reservation.actionTime)} />
              {reservation.approvalStatus === 'WAITING_HOST' && (
                <InfoRow label="승인 기한" value={formatDateTime(reservation.approvalDeadlineAt)} />
              )}
              <InfoRow label="승인 일시" value={formatDateTime(reservation.approvedAt)} />
            </Section>

            {!!reservation.request && (
              <Section title="요청사항">
                <View style={styles.requestContainer}>
                  <Text style={[FONTS.fs_14_regular, styles.requestText]}>{reservation.request}</Text>
                </View>
              </Section>
            )}
            {(reservation.cancelReason || reservation.cancelledByType) && (
              <Section title={status === 'REJECTED' ? '반려 정보' : '취소 정보'}>
                <InfoRow label="처리 주체" value={CANCELLED_BY[reservation.cancelledByType]} />
                <InfoRow label="사유" value={reservation.cancelReason} />
              </Section>
            )}

            <Section title="결제정보">
              <InfoRow label="결제상태" value={!payment ? '결제 정보 없음' : payment.paymentRequired === false
                ? '결제 불필요' : PAYMENT_STATUS[payment.paymentStatus] ?? '결제 대기'} />
              <InfoRow label="선택 옵션" value={payment?.selectedPriceOptionName} />
              <InfoRow label="옵션 금액" value={won(payment?.selectedPriceOptionAmount)} />
              <InfoRow label="신청 금액" value={won(payment?.reservationAmount)} />
              <InfoRow label="결제 금액" value={won(payment?.totalAmount)} />
              <InfoRow label="취소 금액" value={won(payment?.cancelledAmount)} />
              <InfoRow label="결제 일시" value={formatDateTime(payment?.paidAt)} />
              <InfoRow label="결제 취소 일시" value={formatDateTime(payment?.cancelledAt)} />
            </Section>

            {(reservation.canApprove || reservation.canReject) && (
              <View style={styles.pendingActionRow}>
                {reservation.canApprove && (
                  <ButtonWhite title="신청 승인" onPress={() => openDecision('approve')}
                    disabled={loading || !!loadError} backgroundColor={COLORS.primary_blue}
                    textColor={COLORS.grayscale_0} style={styles.pendingActionButton} />
                )}
                {reservation.canReject && (
                  <ButtonWhite title="신청 반려" onPress={() => openDecision('reject')}
                    disabled={loading || !!loadError} outlined borderColor={COLORS.grayscale_300}
                    style={[styles.pendingActionButton, styles.pendingActionButtonLast]} />
                )}
              </View>
            )}
          </>
        )}
      </ScrollView>
      <AlertModal
        visible={decision != null}
        title={rejecting ? '신청을 반려할까요?' : '신청을 승인할까요?'}
        message={rejecting ? '해당 신청을 반려하면 게스트에게 안내되며, 신청은 취소돼요.' : '승인하면 게스트의 콘텐츠 신청이 확정돼요.'}
        buttonText={rejecting ? '반려하기' : '승인하기'}
        buttonText2="취소"
        color={rejecting ? COLORS.primary_orange : COLORS.primary_blue}
        onPress={submit}
        onPress2={closeDecision}
        onRequestClose={closeDecision}
        buttonDisabled={saving || (rejecting && !finalReason)}
        selectionLabel={rejecting ? '반려 사유' : undefined}
        selectionPlaceholder="반려 사유를 선택해 주세요"
        selectionOptions={rejecting ? REASONS : undefined}
        selectionOpen={reasonOpen}
        selectedOption={reason}
        onToggleSelection={() => setReasonOpen(value => !value)}
        onSelectOption={option => { setReason(option); setReasonOpen(false); }}
        customOptionLabel={DIRECT_INPUT}
        customInputValue={customReason}
        customInputPlaceholder="반려 사유를 직접 입력해 주세요"
        onChangeCustomInput={setCustomReason}
        customContent={decisionError ? (
          <Text accessibilityRole="alert" style={styles.highlightText}>{decisionError}</Text>
        ) : null}
      />
    </View>
  );
}
