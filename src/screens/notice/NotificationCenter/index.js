import {markdownToPreviewText} from '@utils/markdownPreview';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import api from '@utils/api/axiosInstance';
import EmptyState from '@components/EmptyState';
import { openNotificationTarget } from '@utils/notifications';
import {isChatMessageNotification} from '@utils/partyChatNotification';
import { FONTS } from '@constants/fonts';
import { COLORS } from '@constants/colors';
import useUserStore from '@stores/userStore';
import GuesthouseProfileList from '@components/modals/HostMy/Guesthouse/GuesthouseProfileList';
import NotificationList from './NotificationList';

import ChevronLeftIcon from '@assets/images/chevron_left_gray.svg';
import ChevronDownIcon from '@assets/images/chevron_down_gray.svg';
import ChevronUpIcon from '@assets/images/chevron_up_gray.svg';
import SettingIcon from '@assets/images/settings_gray.svg';
import styles from './NotificationCenter.styles';

const FILTER_CHIPS = [
  { key: 'all', label: '전체' },
  { key: 'roomReservation', label: '객실 예약' },
  { key: 'partyReservation', label: '콘텐츠 신청' },
  { key: 'partyChat', label: '콘텐츠 채팅' },
  { key: 'review', label: '리뷰' },
  { key: 'staff', label: '스탭' },
  { key: 'settlement', label: '정산' },
  { key: 'notice', label: '공지사항' },
];

const extractItems = data =>
  Array.isArray(data?.content)
    ? data.content
    : Array.isArray(data)
      ? data
      : [];

const formatDate = value => {
  if (!value) {
    return '';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }

  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMinutes = Math.max(0, Math.floor(diffMs / 60000));

  if (diffMinutes < 1) {
    return '방금 전';
  }

  if (diffMinutes < 60) {
    return `${diffMinutes}분 전`;
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `${diffHours}시간 전`;
  }

  const year = String(date.getFullYear()).slice(2);
  const month = String(date.getMonth() + 1).padStart(1, '0');
  const day = String(date.getDate()).padStart(1, '0');
  return `${year}.${month}.${day}`;
};

const normalizeType = type => {
  const rawType = String(type || '').toUpperCase();

  if (rawType === 'PARTY_CHAT_HOST_READY') {
    return 'partyChat';
  }

  if (rawType === 'ALL_NOTICE' || rawType === 'ALL_EVENT') {
    return 'notice';
  }

  if (rawType.includes('REVIEW')) {
    return 'review';
  }

  if (rawType.startsWith('SETTLEMENT') || rawType.includes('SETTLEMENT')) {
    return 'settlement';
  }

  if (rawType.startsWith('PARTY_')) {
    return 'partyReservation';
  }

  if (rawType.includes('RECRUIT') || rawType.includes('STAFF')) {
    return 'staff';
  }

  return 'roomReservation';
};

const normalizeStatus = type => {
  const rawType = String(type || '').toUpperCase();

  if (
    rawType.includes('CANCELLED') ||
    rawType.includes('REFUND')
  ) {
    return 'cancelled';
  }

  if (rawType.includes('NEW')) {
    return 'pending';
  }

  return 'confirmed';
};

const buildLines = item => {
  const candidates = [
    item?.content,
    item?.body,
    item?.message,
    item?.description,
    item?.subtitle,
  ].filter(Boolean);

  const first = candidates[0];
  if (!first) {
    return ['알림 상세를 확인해주세요.'];
  }

  const preview = normalizeType(item?.type) === 'notice'
    ? markdownToPreviewText(first)
    : String(first);
  if (!preview.trim()) {
    return ['알림 상세를 확인해주세요.'];
  }

  return preview
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
    .slice(0, 2);
};

const buildNotificationTitle = item => {
  if (normalizeType(item?.type) !== 'partyReservation' || !item?.partyTitle) {
    return item?.title || '새로운 알림';
  }

  const titlePrefix = String(item?.title || '').match(/^\[[^\]]+\]/)?.[0];
  const dateParts = String(item?.partyDate || '').split('-');
  const dateLabel =
    dateParts.length === 3
      ? `${Number(dateParts[1])}/${Number(dateParts[2])}`
      : '';
  const partyLabel = dateLabel
    ? `${dateLabel} · ${item.partyTitle}`
    : item.partyTitle;

  return `${titlePrefix || '[콘텐츠]'} ${partyLabel}`;
};

const mapNotificationItem = item => {
  const type = [item?.type, item?.notificationType, item?.targetType].some(value => normalizeType(value) === 'partyChat')
    ? 'partyChat'
    : normalizeType(item?.type ?? item?.targetType);
  return {
    id: String(item?.id ?? `${Date.now()}-${Math.random()}`),
    notificationId: item?.id ?? null,
    type: /^\[(콘텐츠|숙소|게스트하우스) 후기\]/.test(item?.title ?? '')
      ? 'review'
      : type,
    status: normalizeStatus(item?.type),
    title: type === 'partyChat' ? item?.title || '콘텐츠 채팅 알림' : buildNotificationTitle(item),
    lines: buildLines(item),
    date: formatDate(item?.createdAt),
    isRead: Boolean(item?.isRead),
    guesthouseId: item?.guesthouseId || null,
    rawItem: item,
  };
};

const NotificationCenter = ({route}) => {
  const navigation = useNavigation();
  const hostProfile = useUserStore(state => state.hostProfile);
  const globalSelectedGuesthouseId = useUserStore(state => state.selectedGuesthouseId);
  const setSelectedGuesthouseId = useUserStore(state => state.setSelectedGuesthouseId);
  const [selectedFilter, setSelectedFilter] = useState(
    route?.params?.initialFilter === 'partyChat' ? 'partyChat' : 'all',
  );
  const [isGuesthouseListVisible, setIsGuesthouseListVisible] = useState(false);
  const [selectedProfileId, setSelectedProfileId] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [markingAllRead, setMarkingAllRead] = useState(false);

  const guesthouseProfiles = useMemo(
    () =>
      Array.isArray(hostProfile?.guesthouseProfiles)
        ? hostProfile.guesthouseProfiles
          .filter(
            item =>
              item?.applicationStatus === '승인 완료' ||
              item?.applicationStatus === 'APPROVED' ||
              item?.status === '승인 완료' ||
              item?.status === 'APPROVED',
          )
          .map((item, index) => {
            const ghId = String(item?.guesthouseId ?? item?.profileKey ?? `guesthouse-${index}`);
            // 현재 알림 리스트에서 해당 게하의 안 읽은 알림 개수를 계산
            const count = notifications.filter(
              n => !n.isRead && String(n.guesthouseId) === ghId
            ).length;

            return {
              id: ghId,
              guesthouseId: item?.guesthouseId ?? null,
              name: item?.guesthouseName || '게스트하우스',
              photoUrl: item?.profileImageUrl || null,
              noticeCount: count,
            };
          })
        : [],
    [hostProfile?.guesthouseProfiles, notifications],
  );

  useEffect(() => {
    if (!guesthouseProfiles.length) {
      if (selectedProfileId !== null) {
        setSelectedProfileId(null);
      }
      return;
    }

    const hasSelected = guesthouseProfiles.some(
      profile => profile.id === selectedProfileId,
    );

    if (!hasSelected) {
      // 전역에서 선택된 게하가 있다면 그걸 우선 적용, 없으면 첫 번째 게하
      const match = guesthouseProfiles.find(
        p => String(p.id) === String(globalSelectedGuesthouseId) || String(p.guesthouseId) === String(globalSelectedGuesthouseId)
      );
      if (match) {
        setSelectedProfileId(match.id);
      } else {
        setSelectedProfileId(guesthouseProfiles[0].id);
      }
    }
  }, [guesthouseProfiles, selectedProfileId, globalSelectedGuesthouseId]);

  const selectedGuesthouse = useMemo(
    () =>
      guesthouseProfiles.find(item => item.id === selectedProfileId) ||
      guesthouseProfiles[0] ||
      null,
    [guesthouseProfiles, selectedProfileId],
  );

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const { data } = await api.get('/host/notifications/me', {
        params: {category: 'ALL', page: 0, size: 50},
      });

      const items = extractItems(data);
      setNotifications(items.filter(item => !isChatMessageNotification(item)).map(mapNotificationItem));
    } catch (error) {
      console.warn(
        '[NotificationCenter] failed to fetch notifications:',
        error?.message,
      );
      const body = error?.response?.data;
      const message = [body?.originalMessage, body?.message, body?.error]
        .find(value => typeof value === 'string' && value.trim());
      setLoadError(message ?? '알림을 불러오지 못했어요.');
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchNotifications();
    }, [fetchNotifications]),
  );

  const filteredNotifications = useMemo(() => {
    let result = notifications;

    // 1. 게스트하우스별 필터링
    if (selectedGuesthouse) {
      result = result.filter(
        item =>
          (!item.guesthouseId && ['notice', 'review', 'partyChat'].includes(item.type)) ||
          String(item.guesthouseId) === String(selectedGuesthouse.guesthouseId ?? selectedGuesthouse.id)
      );
    }

    // 2. 탭 필터링 (전체, 객실 예약, 파티 예약 등)
    if (selectedFilter !== 'all') {
      result = result.filter(item => item.type === selectedFilter);
    }

    return result;
  }, [notifications, selectedFilter, selectedGuesthouse]);

  const handleReadAll = async () => {
    if (markingAllRead) {
      return;
    }

    try {
      setMarkingAllRead(true);
      await api.patch('/host/notifications/read-all');
      setNotifications(prev => prev.map(item => ({ ...item, isRead: true })));
    } catch (error) {
      console.warn(
        '[NotificationCenter] failed to mark all as read:',
        error?.message,
      );
    } finally {
      setMarkingAllRead(false);
    }
  };

  const handlePressItem = async (item) => {
    // 1. 알림 클릭 시 해당 알림의 게스트하우스 컨텍스트로 전역 상태 변경
    const targetGuesthouseId = item.guesthouseId || item.rawItem?.guesthouseId;
    if (targetGuesthouseId) {
      setSelectedGuesthouseId(targetGuesthouseId);
    }

    setNotifications(prev =>
      prev.map(notification =>
        notification.notificationId === item.notificationId
          ? { ...notification, isRead: true }
          : notification,
      ),
    );

    await openNotificationTarget(item.rawItem);
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <TouchableOpacity
            style={styles.iconButton}
            activeOpacity={0.8}
            onPress={() => navigation.goBack()}>
            <ChevronLeftIcon width={24} height={24} />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.selectorButton}
            activeOpacity={0.8}
            onPress={() => setIsGuesthouseListVisible(true)}>
            <Text
              style={[FONTS.fs_20_semibold, styles.selectorText]}
              numberOfLines={1}>
              {selectedGuesthouse?.name || '프로필 선택'}
            </Text>
            {isGuesthouseListVisible ? (
              <ChevronUpIcon width={16} height={16} />
            ) : (
              <ChevronDownIcon width={16} height={16} />
            )}
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.iconButton}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('NotificationSettings')}>
          <SettingIcon width={22} height={22} />
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipRow}>
        {FILTER_CHIPS.map(chip => {
          const isSelected = chip.key === selectedFilter;

          return (
            <TouchableOpacity
              key={chip.key}
              style={[styles.chip, isSelected && styles.chipActive]}
              activeOpacity={0.8}
              onPress={() => setSelectedFilter(chip.key)}>
              <Text
                style={[
                  FONTS.fs_14_medium,
                  styles.chipText,
                  isSelected && styles.chipTextActive,
                ]}>
                {chip.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>

      <View style={styles.actionRow}>
        <TouchableOpacity
          style={styles.actionButton}
          activeOpacity={0.8}
          onPress={handleReadAll}>
          <Text style={[FONTS.fs_12_medium, styles.actionButtonText]}>
            {markingAllRead ? '처리 중' : '전체 읽음'}
          </Text>
        </TouchableOpacity>
      </View>

      {loading && !notifications.length ? (
        <View style={styles.listContainer} accessible accessibilityLabel="알림을 불러오는 중">
          {[0, 1, 2].map(index => (
            <View key={index} style={styles.notificationItem}>
              <View style={[styles.iconWrap, styles.skeletonIcon]} />
              <View style={styles.notificationContent}>
                <View style={[styles.skeletonLine, {width: '64%', height: 20}]} />
                <View style={[styles.skeletonLine, {width: '88%', height: 16}]} />
                <View style={[styles.skeletonLine, {width: 52, height: 12}]} />
              </View>
            </View>
          ))}
        </View>
      ) : loadError && !notifications.length ? (
        <EmptyState title={loadError} buttonText="다시 시도" onPressButton={fetchNotifications} />
      ) : (
        <NotificationList items={filteredNotifications} onPressItem={handlePressItem} />
      )}

      <GuesthouseProfileList
        visible={isGuesthouseListVisible}
        onClose={() => setIsGuesthouseListVisible(false)}
        items={guesthouseProfiles}
        selectedId={selectedProfileId}
        onSelect={item => {
          setSelectedProfileId(item.id);
          setIsGuesthouseListVisible(false);
        }}
        onAdd={() => {
          setIsGuesthouseListVisible(false);
          navigation.navigate('StoreRegisterForm1');
        }}
      />
    </View>
  );
};

export default NotificationCenter;
