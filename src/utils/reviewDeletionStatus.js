export const getReviewDeletionLabel = status => {
  switch (status) {
    case 'PENDING':
      return '삭제 요청 검토 중';
    case 'REJECTED':
      return '삭제 요청 반려';
    case 'APPROVED':
      return '삭제 요청 승인';
    default:
      return '삭제 요청';
  }
};

export const canRequestReviewDeletion = status => status == null || status === 'NONE';
