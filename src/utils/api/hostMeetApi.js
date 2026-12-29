import axios from 'axios';
import useUserStore from '@stores/userStore';
import {tryRefresh} from '@utils/auth/login';
import api from './axiosInstance';

// The normal client logs response bodies in development, so use a quiet request for the invitation token.
async function requestPartyChatInvitationLink(method, partyId, signal) {
  const request = () => axios.request({
    method,
    url: `/host/parties/instances/${partyId}/chat/invitation-link`,
    signal,
    baseURL: process.env.API_BASE_URL,
    withCredentials: true,
    timeout: 5000,
    headers: {Authorization: `Bearer ${useUserStore.getState().accessToken}`},
  });
  try {
    return await request();
  } catch (error) {
    if (signal?.aborted || error.response?.status !== 401 || !(await tryRefresh())) throw error;
    return request();
  }
}

const hostMeetApi = {
  getPartyChatInvitationLink: (partyId, signal) =>
    requestPartyChatInvitationLink('GET', partyId, signal),
  issuePartyChatInvitationLink: (partyId, signal) =>
    requestPartyChatInvitationLink('POST', partyId, signal),
  revokePartyChatInvitationLink: (partyId, signal) =>
    requestPartyChatInvitationLink('DELETE', partyId, signal),

  // 오늘 파티 전체 조회
  getTodayParties: () =>
    api.get('/host/parties/daily'),

  // 사장님 파티 공고 전체 조회
  getMyParties: () =>
    api.get('/host/parties/templates'),

  // 오늘 파티 상세 조회
  getPartyDetail: (partyId) =>
    api.get(`/host/parties/daily/${partyId}`),

  // 개별 파티 전체(히스토리) 조회
  getAllParties: () =>
    api.get('/host/parties/all'),

  // 파티 템플릿 상세 조회
  getPartyTemplateDetail: (templateId) =>
    api.get(`/host/parties/templates/${templateId}`),

  // 템플릿으로 생성된 현재 신청 관리 대상 일별 파티 조회
  getTemplateDailyParties: (templateId) =>
    api.get(`/host/parties/templates/${templateId}/daily`),

  getTemplateReviews: (templateId, params, signal) =>
    api.get(`/host/parties/templates/${templateId}/reviews`, {params, signal}),

  // 콘텐츠 시작 전날 참가자에게 함께 전달할 사장님 안내
  getPartyReminderNote: templateId =>
    api.get(`/host/parties/templates/${templateId}/reminder-note`),

  updatePartyReminderNote: (templateId, note) =>
    api.put(`/host/parties/templates/${templateId}/reminder-note`, {note}),

  // 콘텐츠 회차 채팅 상태
  getPartyChatStatus: partyId =>
    api.get(`/host/parties/instances/${partyId}/chat`),

  postReviewReply: (reviewId, reply) =>
    api.post(`/host/party-reviews/${reviewId}/replies`, {reply}),

  requestReviewDeletion: (reviewId, reason) =>
    api.post(`/host/party-reviews/${reviewId}/delete-requests`, {reason}),

  // 파티 공고 등록
  createParty: (data) =>
    api.post('/host/parties/templates', data),

  // 파티 공고 수정
  updateParty: (templateId, data) =>
    api.put(`/host/parties/templates/${templateId}`, data),

  // 파티 공고 삭제
  deleteParty: (templateId) =>
    api.delete(`/host/parties/templates/${templateId}`),

  // 개별 파티 모집 상태 변경
  updateDailyPartyStatus: (partyId, partyStatus) =>
    api.patch(`/host/parties/daily/${partyId}/status`, null, {
      params: {
        partyStatus,
      },
    }),

  // 오늘 파티 최대 인원 수정
  updatePartyMaxAttendees: (partyId, maxAttendees) =>
    api.patch(`/host/parties/daily/${partyId}/max-attendees`, null, {
      params: {
        maxAttendees,
      },
    }),

  getPartyReservationDetail: (reservationId, signal) =>
    api.get(`/host/parties/reservations/${reservationId}`, {signal}),

  // 날짜별 파티 예약 요약 조회
  getPartyReservationSummary: (guesthouseId, date, partyId) =>
    api.get(`/host/parties/daily/${guesthouseId}/reservations/summary`, {
      params: {
        date,
        ...(partyId != null ? {partyId} : {}),
      },
    }),

  // 오늘 파티 취소
  cancelParty: (partyId) =>
    api.patch(`/host/parties/daily/${partyId}/cancel`),

  // 모임 템플릿 신청 오픈 상태 토글 API
  updatePartyApplicationOpen: (templateId, isApplyOpen) =>
    api.patch(`/host/parties/templates/${templateId}/application-open`, null, {
      params: {
        isApplyOpen,
      },
    }),

  // 호스트 파티 설정 화면 통합 조회 API
  getPartySettings: (guesthouseId, templateId) =>
    api.get(`/host/guesthouses/${guesthouseId}/party-settings`, {
      params: templateId != null ? {templateId} : undefined,
    }),

  // 모임 예약 승인/거절 API
  approvePartyReservation: (partyId, reservationId, isApproved, cancelReason = '') =>
    api.post(`/host/parties/daily/${partyId}/reservations/${reservationId}/approve`, null, {
      params: {
        isApproved,
        cancelReason,
      },
    }),
};

export default hostMeetApi;
