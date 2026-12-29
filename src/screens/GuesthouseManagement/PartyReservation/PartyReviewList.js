import React, {useCallback, useRef, useState} from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {FlatList, Image, Pressable, ScrollView, StyleSheet, Text, View} from 'react-native';

import StarIcon from '@assets/images/star_white.svg';
import EmptyState from '@components/EmptyState';
import {COLORS} from '@constants/colors';
import {FONTS} from '@constants/fonts';
import hostMeetApi from '@utils/api/hostMeetApi';
import {canRequestReviewDeletion, getReviewDeletionLabel} from '@utils/reviewDeletionStatus';
import PartyReviewActionModal from './PartyReviewActionModal';

const PAGE_SIZE = 10;

const ReviewPlaceholder = () => (
  <View style={styles.card} accessible accessibilityLabel="리뷰를 불러오는 중">
    <View style={[styles.placeholder, styles.namePlaceholder]} />
    <View style={[styles.placeholder, styles.photo]} />
    <View style={[styles.placeholder, styles.textPlaceholder]} />
  </View>
);

const ReviewPhoto = ({uri}) => {
  const [status, setStatus] = useState('loading');
  return (
    <View style={[styles.photo, styles.placeholder]}>
      {status !== 'error' && (
        <Image
          source={{uri}}
          onLoad={() => setStatus('loaded')}
          onError={() => setStatus('error')}
          style={[styles.photo, status === 'loading' && styles.hidden]}
          accessibilityLabel="리뷰 사진"
        />
      )}
      {status === 'error' && <Text style={styles.secondary}>사진을 불러올 수 없어요</Text>}
    </View>
  );
};

const ReviewCard = ({item, onAction}) => (
  <View style={styles.card}>
    <View style={styles.header}>
      <Text style={styles.name}>{item.nickname}</Text>
      {item.reviewRating != null && (
        <View style={styles.rating}>
          <StarIcon width={14} height={14} />
          <Text style={styles.ratingText}>{item.reviewRating}</Text>
        </View>
      )}
      <Pressable
        accessibilityRole="button"
        disabled={!canRequestReviewDeletion(item.deleteRequestStatus)}
        style={styles.deleteButton}
        onPress={() => onAction({type: 'delete', reviewId: item.reviewId})}>
        <Text style={canRequestReviewDeletion(item.deleteRequestStatus) ? styles.deleteText : styles.secondary}>
          {getReviewDeletionLabel(item.deleteRequestStatus)}
        </Text>
      </Pressable>
    </View>
    {item.createdAt && <Text style={styles.secondary}>{item.createdAt.slice(0, 10)}</Text>}
    {!!item.imageUrls?.length && (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.photos}>
        {item.imageUrls.map((uri, index) => (
          <ReviewPhoto key={`${uri}-${index}`} uri={uri} />
        ))}
      </ScrollView>
    )}
    {!!item.reviewDetail && (
      <View style={styles.reviewDetail}>
        <Text style={styles.body}>{item.reviewDetail}</Text>
      </View>
    )}
    {item.replies?.length ? (
      <View style={styles.reply}>
        <Text style={styles.secondary}>사장님의 한마디</Text>
        {item.replies.map((reply, index) => (
          <Text key={index} style={styles.body}>{reply}</Text>
        ))}
      </View>
    ) : (
      <Pressable
        accessibilityRole="button"
        style={styles.reply}
        onPress={() => onAction({type: 'reply', reviewId: item.reviewId})}>
        <Text style={styles.replyAction}>답글 달기</Text>
      </Pressable>
    )}
  </View>
);

const PartyReviewList = ({templateId}) => {
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(null);
  const [loading, setLoading] = useState('initial');
  const [failure, setFailure] = useState(null);
  const [action, setAction] = useState(null);
  const [postedReplies, setPostedReplies] = useState({});
  const request = useRef(null);
  const hasLoaded = useRef(false);

  const loadPage = useCallback(async (number, mode) => {
    if (request.current && mode !== 'refresh') {
      return;
    }
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setLoading(mode);
    setFailure(null);
    try {
      const {data} = await hostMeetApi.getTemplateReviews(
        templateId,
        {page: number, size: PAGE_SIZE, sort: 'createdAt,desc'},
        controller.signal,
      );
      if (controller.signal.aborted) {
        return;
      }
      setReviews(current => {
        if (number === 0) {
          return data.content;
        }
        const existingIds = new Set(current.map(review => review.reviewId));
        return [...current, ...data.content.filter(review => !existingIds.has(review.reviewId))];
      });
      setPage({number: data.number, last: data.last});
      hasLoaded.current = true;
    } catch (error) {
      if (!controller.signal.aborted) {
        const body = error?.response?.data;
        const message = [body?.originalMessage, body?.message, body?.error]
          .find(value => typeof value === 'string' && value.trim());
        setFailure({number, mode, message: message ?? '리뷰를 불러오지 못했어요.'});
      }
    } finally {
      if (request.current === controller) {
        request.current = null;
        setLoading(null);
      }
    }
  }, [templateId]);

  useFocusEffect(useCallback(() => {
    loadPage(0, hasLoaded.current ? 'refresh' : 'initial');
    return () => {
      request.current?.abort();
      request.current = null;
    };
  }, [loadPage]));

  const retry = () => loadPage(failure.number, failure.mode);
  const handleActionSuccess = value => {
    if (action.type === 'reply') {
      setPostedReplies(current => ({...current, [action.reviewId]: value}));
    } else {
      loadPage(0, 'refresh');
    }
    setAction(null);
  };

  return (
    <>
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.listContent}
      data={reviews}
      keyExtractor={item => String(item.reviewId)}
      renderItem={({item}) => {
        const reply = postedReplies[item.reviewId];
        const replies = item.replies ?? [];
        return (
          <ReviewCard
            item={reply && !replies.includes(reply) ? {...item, replies: [...replies, reply]} : item}
            onAction={setAction}
          />
        );
      }}
      refreshing={loading === 'refresh'}
      onRefresh={() => loadPage(0, 'refresh')}
      onEndReached={() => {
        if (page && !page.last && !loading && !failure) {
          loadPage(page.number + 1, 'more');
        }
      }}
      onEndReachedThreshold={0.3}
      ListEmptyComponent={
        loading === 'initial' ? (
          <View>
            <ReviewPlaceholder />
            <ReviewPlaceholder />
          </View>
        ) : failure ? (
          <EmptyState title={failure.message} buttonText="다시 시도" onPressButton={retry} />
        ) : page ? (
          <EmptyState title="아직 작성된 리뷰가 없어요" />
        ) : null
      }
      ListFooterComponent={
        loading === 'more' ? <ReviewPlaceholder /> :
          failure && reviews.length > 0 ? (
            <EmptyState title={failure.message} buttonText="다시 시도" onPressButton={retry} />
          ) : null
      }
    />
    {action && (
      <PartyReviewActionModal
        action={action}
        onClose={() => setAction(null)}
        onSuccess={handleActionSuccess}
        onConflict={() => loadPage(0, 'refresh')}
      />
    )}
    </>
  );
};

const styles = StyleSheet.create({
  list: {flex: 1},
  listContent: {paddingTop: 12, paddingBottom: 24},
  card: {
    marginHorizontal: 12,
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.grayscale_300,
    gap: 8,
  },
  header: {flexDirection: 'row', alignItems: 'center', gap: 8},
  rating: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 100,
    backgroundColor: COLORS.grayscale_800,
  },
  ratingText: {...FONTS.fs_14_semibold, color: COLORS.grayscale_0},
  deleteButton: {marginLeft: 'auto', paddingVertical: 4},
  deleteText: {...FONTS.fs_12_medium, color: COLORS.semantic_red},
  replyAction: {...FONTS.fs_14_semibold, color: COLORS.primary_blue, textAlign: 'center'},
  name: {...FONTS.fs_14_semibold, color: COLORS.grayscale_900},
  secondary: {...FONTS.fs_12_medium, color: COLORS.grayscale_600},
  body: {...FONTS.fs_14_regular, color: COLORS.grayscale_900, lineHeight: 20},
  reviewDetail: {
    borderWidth: 1,
    borderColor: COLORS.grayscale_200,
    padding: 12,
    borderRadius: 20,
  },
  reply: {padding: 8, borderRadius: 8, backgroundColor: COLORS.grayscale_100, gap: 4},
  photos: {gap: 8},
  photo: {width: 100, height: 100, borderRadius: 4, justifyContent: 'center', alignItems: 'center'},
  hidden: {opacity: 0},
  placeholder: {backgroundColor: COLORS.grayscale_200},
  namePlaceholder: {width: 96, height: 16, borderRadius: 4},
  textPlaceholder: {width: '80%', height: 16, borderRadius: 4},
});

export default PartyReviewList;
