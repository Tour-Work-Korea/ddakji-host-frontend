import React, { useState, useRef, useCallback } from 'react';
import {useFocusEffect} from '@react-navigation/native';
import {
  View,
  Text,
  FlatList,
  Image,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  Alert,
} from 'react-native';

import { COLORS } from '@constants/colors';
import { FONTS } from '@constants/fonts';
import EmptyState from '@components/EmptyState';
import hostGuesthouseApi from '@utils/api/hostGuesthouseApi';
import AddReviewCommentModal from '@components/modals/HostMy/Guesthouse/AddReviewCommentModal';
import PartyReviewActionModal from '@screens/GuesthouseManagement/PartyReservation/PartyReviewActionModal';
import {canRequestReviewDeletion, getReviewDeletionLabel} from '@utils/reviewDeletionStatus';

import EmptyIcon from '@assets/images/wa_orange_noreview.svg';
import StarIcon from '@assets/images/star_white.svg';

const PAGE_SIZE = 10;
const SORT = 'id';

const ReviewSkeleton = () => (
  <View style={styles.card} accessible accessibilityLabel="리뷰를 불러오는 중">
    <View style={styles.userRow}>
      <View style={[styles.skeleton, {width: 72, height: 18}]} />
      <View style={[styles.skeleton, {width: 56, height: 22}]} />
      <View style={[styles.skeleton, styles.deleteButton, {width: 56, height: 18}]} />
    </View>
    <View style={[styles.skeleton, {height: 40}]} />
    <View style={[styles.skeleton, {height: 36}]} />
  </View>
);

// 댓글 없는거 우선 + 최신(id) 정렬
const prioritizeNoReplies = (list) =>
  [...list].sort((a, b) => {
    const aLen = (a.replies || []).length;
    const bLen = (b.replies || []).length;
    if (aLen !== bLen) return aLen - bLen;    // 0(없음) 먼저
    return (b.id ?? 0) - (a.id ?? 0);         // id
  });

// isJobReview=false만 남기고 replies 정규화
const normalize = (arr = []) =>
  arr
    .filter((r) => r && r.isJobReview === false)
    .map((r) => ({ ...r, replies: Array.isArray(r.replies) ? r.replies : [] }));

const MyGuesthouseReviewList = ({ guesthouseId }) => {
  // 목록/페이지 상태
  const [reviews, setReviews] = useState([]);
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(true);

  // 로딩 상태
  const [initialLoading, setInitialLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const inFlight = useRef(null);
  const hasLoaded = useRef(false);

  // 답글달기 모달
  const [replyModalOpen, setReplyModalOpen] = useState(false);
  const [activeReviewId, setActiveReviewId] = useState(null);

  // 리뷰 삭제요청 모달
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [activeDeleteReviewId, setActiveDeleteReviewId] = useState(null);

  const fetchPage = useCallback(
    async (p, { replace = false } = {}) => {
      // 중복 호출 방지
      if (inFlight.current && !replace) return;
      const request = {};
      inFlight.current = request;

      // 상태별 스피너
      if (replace) {
        setInitialLoading(false);
        setLoadingMore(false);
        setRefreshing(true);
      } else if (p === 0) {
        setInitialLoading(true);
        setRefreshing(false);
        setLoadingMore(false);
      } else {
        setLoadingMore(true);
      }

      try {
        const res = await hostGuesthouseApi.getGuesthouseReviews({
          guesthouseId,
          page: p,
          size: PAGE_SIZE,
          sort: SORT,
        });
        if (inFlight.current !== request) return;

        const content = Array.isArray(res?.data?.content)
          ? res.data.content
          : Array.isArray(res?.data)
          ? res.data
          : [];

        const last = res?.data?.last ?? true;

        const normalized = normalize(content);
        
        // 댓글 없는 리뷰 우선 + id 최신
        setReviews(prev => {
          const merged = replace || p === 0 ? normalized : [...prev, ...normalized];
          const deduped = Array.from(new Map(merged.map(r => [String(r.id), r])).values());
          return prioritizeNoReplies(deduped);
        });

        setPage(p);
        setHasNext(!last);
        hasLoaded.current = true;
      } catch (e) {
        console.log('리뷰 불러오기 실패:', e?.message ?? e);
      } finally {
        if (inFlight.current === request) {
          setRefreshing(false);
          setInitialLoading(false);
          setLoadingMore(false);
          inFlight.current = null;
        }
      }
    }, [guesthouseId]
  );

  // 첫 로드 & guesthouse 변경 시
  useFocusEffect(useCallback(() => {
    if (guesthouseId) fetchPage(0, {replace: hasLoaded.current});
    return () => {
      inFlight.current = null;
    };
  }, [guesthouseId, fetchPage]));

  // 무한 스크롤
  const handleEndReached = () => {
    if (initialLoading || refreshing || loadingMore) return;
    if (!hasNext) return;
    fetchPage(page + 1);
  };

  // 당겨서 새로고침
  const handleRefresh = () => {
    if (initialLoading || refreshing) return;
    fetchPage(0, { replace: true });
  };

  // 리뷰
  const renderItem = ({ item }) => {
    const images = Array.isArray(item.imgUrls) ? item.imgUrls : [];
    const hasReplies = (item.replies || []).length > 0;
    const reviewDetail = item.reviewDetail?.trim();
    const canDelete = canRequestReviewDeletion(item.deleteRequestStatus);

    return (
      <View style={styles.card}>
        <View style={styles.userRow}>
          <Text numberOfLines={1} style={styles.reviewerName}>{item.nickname}</Text>
          {item.reviewRating != null && (
            <View style={styles.ratingBox}>
              <StarIcon width={14} height={14}/>
              <Text style={[FONTS.fs_14_semibold, styles.ratingText]}>{item.reviewRating}</Text>
            </View>
          )}
            <TouchableOpacity 
              accessibilityRole="button"
              disabled={!canDelete}
              style={styles.deleteButton}
              onPress={() => {
                setActiveDeleteReviewId(item.id);
                setDeleteModalOpen(true);
              }}
            >
              <Text style={[FONTS.fs_12_medium, canDelete ? styles.deleteText : styles.replyTitle]}>
                {getReviewDeletionLabel(item.deleteRequestStatus)}
              </Text>
            </TouchableOpacity>
        </View>

        {/* 리뷰 사진 */}
        {images.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            nestedScrollEnabled
            contentContainerStyle={styles.sliderContent}
          >
            {images.map((uri, idx) => (
              <Image
                key={`${item.id}-img-${idx}`}
                source={{ uri }}
                style={styles.slideImage}
                resizeMode="cover"
              />
            ))}
          </ScrollView>
        )}

        {/* 리뷰 내용 */}
        {!!reviewDetail && (
          <View style={styles.reviewDetailContainer}>
            <Text style={[FONTS.fs_14_regular, styles.reviewText]}>
              {reviewDetail}
            </Text>
          </View>
        )}
        
        {/* 사장님 답글 */}
        {hasReplies ? (
          <View style={styles.replyContainer}>
            <Text style={[FONTS.fs_12_medium, styles.replyTitle]}>사장님의 한마디</Text>
            {item.replies.map((rep, i) => (
              <Text key={`${item.id}-rep-${i}`} style={[FONTS.fs_14_regular, styles.replyText]}>
                {rep}
              </Text>
            ))}
          </View>
        ) : (
          <TouchableOpacity
            accessibilityRole="button"
            onPress={() => {
              setActiveReviewId(item.id);
              setReplyModalOpen(true);
            }}
            style={styles.replyButton}
          >
            <Text style={styles.replyButtonText}>답글 달기</Text>
          </TouchableOpacity>
        )}
        
      </View>
    );
  };

  if (initialLoading && !refreshing) {
    return (
      <View style={[styles.listContent, {flex: 1}]}>
        <ReviewSkeleton />
        <ReviewSkeleton />
      </View>
    );
  }

  return (
    <View style={{ flex: 1 }}>
      <FlatList
        data={reviews}
        renderItem={renderItem}
        keyExtractor={(item) => String(item.id)}
        onEndReached={handleEndReached}
        // onEndReached가 어느 시점에서 호출될지 결정 (0.5 → 화면 절반 전 도달 시 호출)
        onEndReachedThreshold={0.5}
        refreshing={refreshing}
        onRefresh={handleRefresh}
        ListFooterComponent={
          loadingMore ? <ReviewSkeleton /> : null
        }
        contentContainerStyle={
          reviews.length === 0
            ? { flex: 1, justifyContent: 'center', alignItems: 'center' }
            : styles.listContent
        }
        ListEmptyComponent={
          <View style={{flex: 1, justifyContent: 'center'}}>
            <EmptyState
              icon={EmptyIcon}
              iconSize={{ width: 96, height: 52 }}
              title="아직 작성된 리뷰가 없어요"
            />
          </View>
        }
      />

      {/* 답글달기 */}
      <AddReviewCommentModal
        visible={replyModalOpen}
        reviewId={activeReviewId}
        onClose={() => setReplyModalOpen(false)}
        onSuccess={() => fetchPage(0, { replace: true })}
      />

      {/* 삭제요청 */}
      {deleteModalOpen && (
        <PartyReviewActionModal
          action={{type: 'delete', reviewId: activeDeleteReviewId}}
          requestDeletion={hostGuesthouseApi.deleteReview}
          onClose={() => setDeleteModalOpen(false)}
          onConflict={() => fetchPage(0, {replace: true})}
          onSuccess={() => {
            setDeleteModalOpen(false);
            fetchPage(0, {replace: true});
          }}
        />
      )}
    </View>
  );
};

export default MyGuesthouseReviewList;

const styles = StyleSheet.create({
  listContent: {paddingTop: 12, paddingBottom: 24},
  skeleton: {
    backgroundColor: COLORS.grayscale_200,
    borderRadius: 8,
  },
  // 리뷰
  card: {
    marginHorizontal: 12,
    marginBottom: 12,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.grayscale_300,
    gap: 8,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  reviewerName: {
    ...FONTS.fs_14_semibold,
    color: COLORS.grayscale_900,
    flexShrink: 1,
  },
  // 별점
  ratingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 100,
    backgroundColor: COLORS.grayscale_800,
    gap: 4,
  },
  ratingText: {
    color: COLORS.grayscale_0,
  },
  // 삭제 버튼
  deleteButton: {
    marginLeft: 'auto',
    paddingVertical: 4,
  },
  deleteText: {
    color: COLORS.semantic_red,
  },

  // 리뷰 이미지
  sliderContent: {
    gap: 8,
  },
  slideImage: {
    width: 100,
    height: 100,
    borderRadius: 4,
    backgroundColor: COLORS.grayscale_200,
  },

  // 리뷰 내용
  reviewDetailContainer: {
    borderWidth: 1,
    borderColor: COLORS.grayscale_200,
    padding: 12,
    borderRadius: 20,
  },
  reviewText: {
    color: COLORS.grayscale_900,
    lineHeight: 20,
  },

  // 사장님 답글
  replyContainer: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: COLORS.grayscale_100,
    gap: 4,
  },
  replyTitle: {
    color: COLORS.grayscale_600,
  },
  replyText: {
    color: COLORS.grayscale_900,
    lineHeight: 20,
  },
  // 답글달기 버튼
  replyButton: {
    padding: 8,
    borderRadius: 8,
    backgroundColor: COLORS.grayscale_100,
    alignItems: 'center',
  },
  replyButtonText: {
    ...FONTS.fs_14_semibold,
    color: COLORS.primary_blue,
  },
});
