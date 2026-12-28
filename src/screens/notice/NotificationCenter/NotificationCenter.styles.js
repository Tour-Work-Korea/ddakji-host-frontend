import {StyleSheet} from 'react-native';

import {COLORS} from '@constants/colors';

const TITLE_LINE_HEIGHT = 26;

export default StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.grayscale_0,
  },
  header: {
    paddingTop: 14,
    paddingBottom: 12,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    marginRight: 12,
  },
  iconButton: {
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 100,
    backgroundColor: COLORS.grayscale_100,
  },
  actionButtonText: {
    color: COLORS.grayscale_700,
  },
  selectorButton: {
    marginLeft: 4,
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
  },
  selectorText: {
    color: COLORS.grayscale_800,
    marginRight: 4,
  },
  chipScroll: {
    flexGrow: 0,
    marginTop: 12,
  },
  chipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    gap: 8,
  },
  actionRow: {
    alignItems: 'flex-end',
    paddingHorizontal: 16,
    marginTop: 10,
    marginBottom: 2,
  },
  chip: {
    flexShrink: 0,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 100,
    backgroundColor: COLORS.grayscale_100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: COLORS.primary_orange,
  },
  chipText: {
    color: COLORS.grayscale_700,
  },
  chipTextActive: {
    color: COLORS.grayscale_0,
  },
  placeholderArea: {
    flex: 1,
  },
  listScrollView: {
    flex: 1,
  },
  listContainer: {
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 28,
  },
  notificationItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 34,
  },
  skeletonIcon: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: COLORS.grayscale_200,
  },
  skeletonLine: {
    borderRadius: 4,
    marginBottom: 6,
    backgroundColor: COLORS.grayscale_200,
  },
  iconWrap: {
    width: 24,
    height: TITLE_LINE_HEIGHT,
    marginRight: 12,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reviewIconWrap: {
    transform: [{translateY: 3}],
  },
  statusBadge: {
    position: 'absolute',
    right: -4,
    bottom: -3,
    width: 16,
    height: 16,
    borderRadius: 100,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadgeConfirm: {
    backgroundColor: COLORS.semantic_blue,
  },
  statusBadgeCancel: {
    backgroundColor: COLORS.semantic_red,
  },
  notificationContent: {
    flex: 1,
    paddingTop: 2,
  },
  notificationTitle: {
    color: COLORS.grayscale_800,
    lineHeight: TITLE_LINE_HEIGHT,
    marginBottom: 4,
  },
  notificationTitleRead: {
    color: COLORS.grayscale_400,
  },
  notificationLine: {
    color: COLORS.grayscale_700,
    lineHeight: 20,
  },
  noticeLine: {
    color: COLORS.grayscale_600,
    lineHeight: 20,
  },
  pendingActionLine: {
    color: COLORS.grayscale_700,
  },
  notificationDate: {
    color: COLORS.grayscale_500,
    marginTop: 6,
  },
  notificationTextRead: {
    color: COLORS.grayscale_400,
  },
  emptyWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  emptyText: {
    color: COLORS.grayscale_500,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
